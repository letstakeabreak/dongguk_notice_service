import type { Meal, MealWeek, WeeklyMealDocument } from '../types/meals';

const VISION_URL = 'https://vision.googleapis.com/v1/images:annotate';
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const WEEKDAYS = ['월요일', '화요일', '수요일', '목요일', '금요일'];
type Days = NonNullable<WeeklyMealDocument['days']>;
type RecordValue = Record<string, unknown>;
type Box = { left: number; right: number; top: number; bottom: number };
type Glyph = Box & { text: string; spaceBefore: boolean; spaceAfter: boolean; confidence: number };
type Line = { text: string; top: number; bottom: number; center: number };

function object(value: unknown): RecordValue {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Vision annotation invalid');
    return value as RecordValue;
}

function list(value: unknown): unknown[] {
    if (!Array.isArray(value)) throw new Error('Vision annotation incomplete');
    return value;
}

function score(value: unknown, minimum: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > 1) throw new Error('Vision confidence insufficient');
    return value;
}

function bounds(value: unknown, width: number, height: number): Box {
    const vertices = list(object(value).vertices).map(value => {
        const point = object(value);
        const x = point.x ?? 0;
        const y = point.y ?? 0;
        if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > width || y > height) throw new Error('Vision coordinates invalid');
        return { x, y };
    });
    if (vertices.length !== 4 || Math.abs(vertices[0].y - vertices[1].y) > height * 0.01 || Math.abs(vertices[2].y - vertices[3].y) > height * 0.01) throw new Error('Vision layout unsupported');
    const box = { left: Math.min(...vertices.map(p => p.x)), right: Math.max(...vertices.map(p => p.x)), top: Math.min(...vertices.map(p => p.y)), bottom: Math.max(...vertices.map(p => p.y)) };
    if (box.left >= box.right || box.top >= box.bottom) throw new Error('Vision coordinates invalid');
    return box;
}

function datesFor(week: MealWeek): string[] {
    const start = new Date(week.start + 'T00:00:00Z');
    const end = new Date(week.end + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(week.start) || !/^\d{4}-\d{2}-\d{2}$/.test(week.end) || !Number.isFinite(+start) || !Number.isFinite(+end) || start.toISOString().slice(0, 10) !== week.start || end.toISOString().slice(0, 10) !== week.end || start.getUTCDay() !== 1 || +end - +start !== 4 * 86_400_000) throw new Error('Vision menu period unsupported');
    return Array.from({ length: 5 }, (_, index) => new Date(+start + index * 86_400_000).toISOString().slice(0, 10));
}

const compact = (value: string) => value.replace(/\s+/g, '');
const centerX = (glyph: Box) => (glyph.left + glyph.right) / 2;
const centerY = (glyph: Box) => (glyph.top + glyph.bottom) / 2;

function inside(glyphs: Glyph[], left: number, right: number, top: number, bottom: number): Glyph[] {
    return glyphs.filter(g => centerX(g) >= left && centerX(g) < right && centerY(g) >= top && centerY(g) < bottom);
}

function lines(glyphs: Glyph[], height: number): Line[] {
    const rows: Glyph[][] = [];
    for (const glyph of [...glyphs].sort((a, b) => centerY(a) - centerY(b) || a.left - b.left)) {
        const row = rows.find(row => Math.abs(centerY(row[0]) - centerY(glyph)) <= height * 0.008);
        if (row) row.push(glyph); else rows.push([glyph]);
    }
    return rows.map(row => {
        row.sort((a, b) => a.left - b.left);
        let text = '';
        for (let index = 0; index < row.length; index++) {
            const glyph = row[index];
            const prior = row[index - 1];
            if (prior && (prior.spaceAfter || glyph.spaceBefore || glyph.left - prior.right > height * 0.007)) text += ' ';
            text += glyph.text;
        }
        const top = Math.min(...row.map(g => g.top));
        const bottom = Math.max(...row.map(g => g.bottom));
        return { text: text.trim(), top, bottom, center: (top + bottom) / 2 };
    }).filter(line => line.text);
}

function headerCells(glyphs: Glyph[], width: number, height: number): Glyph[][] {
    const cells: Glyph[][] = [];
    for (const glyph of [...glyphs].sort((a, b) => a.left - b.left)) {
        const last = cells[cells.length - 1];
        if (!last || glyph.left - Math.max(...last.map(g => g.right)) > width * 0.025) cells.push([glyph]); else last.push(glyph);
    }
    if (cells.length !== 5 || cells.some(cell => lines(cell, height).length !== 1)) throw new Error('Vision menu columns unsupported');
    return cells;
}

/** Only the inspected Namsan five-day table is supported. Layout drift fails closed. */
export function parseNamsanVision(annotation: unknown, week: MealWeek): Days {
    const dates = datesFor(week);
    const response = object(annotation);
    if (response.error) throw new Error('Vision annotation failed');
    const pages = list(object(response.fullTextAnnotation).pages);
    if (pages.length !== 1) throw new Error('Vision page count unsupported');
    const page = object(pages[0]);
    const width = page.width;
    const height = page.height;
    if (typeof width !== 'number' || typeof height !== 'number' || !Number.isInteger(width) || !Number.isInteger(height) || width < 600 || width > 5000 || height < 400 || height > 4000 || width / height < 1.35 || width / height > 1.41) throw new Error('Vision page dimensions unsupported');
    score(page.confidence, 0.85);
    const glyphs: Glyph[] = [];
    // Google DOCUMENT_TEXT_DETECTION returns Page → Block → Paragraph → Word → Symbol.
    // https://docs.cloud.google.com/vision/docs/fulltext-annotations
    for (const block of list(page.blocks)) for (const paragraph of list(object(block).paragraphs)) for (const value of list(object(paragraph).words)) {
        const word = object(value);
        const wordBox = bounds(word.boundingBox, width, height);
        if (wordBox.top > height * 0.813) continue;
        const wordConfidence = score(word.confidence, 0.8);
        for (const value of list(word.symbols)) {
            const symbol = object(value);
            if (typeof symbol.text !== 'string' || !symbol.text || symbol.text.length > 8 || /[\u0000-\u001f\u007f]/.test(symbol.text)) throw new Error('Vision symbol invalid');
            const confidence = Math.min(wordConfidence, score(symbol.confidence, 0.7));
            const box = bounds(symbol.boundingBox, width, height);
            const property = symbol.property ? object(symbol.property) : {};
            const detectedBreak = property.detectedBreak ? object(property.detectedBreak) : {};
            const space = ['SPACE', 'SURE_SPACE', 'EOL_SURE_SPACE'].includes(String(detectedBreak.type));
            glyphs.push({ ...box, text: symbol.text, confidence, spaceBefore: space && detectedBreak.isPrefix === true, spaceAfter: space && detectedBreak.isPrefix !== true });
            if (glyphs.length > 20_000) throw new Error('Vision annotation too complex');
        }
    }
    if (glyphs.length < 100 || glyphs.reduce((sum, glyph) => sum + glyph.confidence, 0) / glyphs.length < 0.9) throw new Error('Vision confidence insufficient');
    const region = (left: number, right: number, top: number, bottom: number) => inside(glyphs, left * width, right * width, top * height, bottom * height);
    const text = (left: number, right: number, top: number, bottom: number) => lines(region(left, right, top, bottom), height).map(line => line.text).join(' ');
    if (!compact(text(0.15, 0.9, 0, 0.13)).includes('동국대남산학사주간메뉴표')) throw new Error('Vision menu title unsupported');
    const dateCells = headerCells(region(0.135, 1, 0.135, 0.167), width, height);
    const weekdayCells = headerCells(region(0.135, 1, 0.167, 0.195), width, height);
    const centers = dateCells.map((cell, index) => {
        const dateText = compact(lines(cell, height)[0].text);
        const date = dates[index];
        if (dateText !== `${Number(date.slice(5, 7))}월${Number(date.slice(8))}일` || compact(lines(weekdayCells[index], height)[0].text) !== WEEKDAYS[index]) throw new Error('Vision menu dates mismatch');
        const center = (Math.min(...cell.map(g => g.left)) + Math.max(...cell.map(g => g.right))) / 2;
        const weekdayCenter = (Math.min(...weekdayCells[index].map(g => g.left)) + Math.max(...weekdayCells[index].map(g => g.right))) / 2;
        if (Math.abs(center - weekdayCenter) > width * 0.025) throw new Error('Vision menu columns mismatch');
        return center;
    });
    const edges = [centers[0] - (centers[1] - centers[0]) / 2, ...centers.slice(1).map((center, index) => (center + centers[index]) / 2), centers[4] + (centers[4] - centers[3]) / 2];
    if (edges[0] < width * 0.12 || edges[0] > width * 0.15 || edges[5] < width * 0.97 || edges[5] > width * 1.02 || centers.slice(1).some((center, index) => center - centers[index] < width * 0.14 || center - centers[index] > width * 0.2)) throw new Error('Vision menu columns unsupported');

    const anchor = (top: number, bottom: number, expected: string) => {
        const value = text(0.07, 0.135, top, bottom);
        const cleaned = compact(value);
        const match = cleaned.match(/^(.+?)\((\d{1,3}(?:,\d{3})*|\d{3,6})원\)$/);
        if (!match || match[1] !== expected || Number(match[2].replaceAll(',', '')) <= 0) throw new Error('Vision meal label or price unsupported');
        return { corner: value.slice(0, value.indexOf('(')).trim(), price: match[2] + '원' };
    };
    const breakfast = anchor(0.196, 0.365, '천원의아침밥');
    const lunchA = anchor(0.365, 0.436, '일반식A');
    const lunchB = anchor(0.436, 0.511, '일반식B');
    const dinner = anchor(0.640, 0.813, '일반식');
    if (compact(text(0.07, 0.135, 0.511, 0.640)) !== '공통') throw new Error('Vision shared side dishes unsupported');
    const hours = (top: number, bottom: number, period: string) => {
        const value = compact(text(0.01, 0.07, top, bottom));
        const match = value.match(new RegExp(`^${period}\\((\\d{1,2}:\\d{2})~(\\d{1,2}:\\d{2})\\)(?:LastOrder(\\d{1,2}:\\d{2}))?$`));
        if (!match || match.slice(1).some(value => value && !/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(value))) throw new Error('Vision operating hours unsupported');
        return [match[1] + '~' + match[2], ...(match[3] ? ['Last Order ' + match[3]] : [])];
    };
    const breakfastHours = hours(0.196, 0.365, '조식');
    const lunchHours = hours(0.365, 0.640, '중식');
    const dinnerHours = hours(0.640, 0.813, '석식');
    const cellLines = (column: number, top: number, bottom: number) => lines(inside(glyphs, edges[column], Math.min(width, edges[column + 1]), top * height, bottom * height), height);
    const items = (cell: Line[], minimum: number) => {
        if (cell.length < minimum || cell.length > 15 || cell.some(line => line.text.length > 100)) throw new Error('Vision menu cell incomplete');
        return cell.map(line => line.text);
    };
    const meal = (period: string, label: { corner: string; price: string }, hours: string[], items: string[]): Meal => ({ period, ...label, hours: [...hours], items, status: 'available' });
    return dates.map((date, column) => {
        const common = items(cellLines(column, 0.511, 0.640), 3);
        const both = cellLines(column, 0.365, 0.511);
        const mergedTop = (0.365 + (0.511 - 0.365) * 0.34) * height;
        const mergedBottom = (0.365 + (0.511 - 0.365) * 0.66) * height;
        // A merged main dish sits at the A/B seam, rather than in either row's body.
        const merged = both.length > 0 && both.every(line => line.center >= mergedTop && line.center <= mergedBottom);
        const a = items(merged ? both : cellLines(column, 0.365, 0.436), 1);
        const b = items(merged ? both : cellLines(column, 0.436, 0.511), 1);
        return { date, meals: [meal('조식', breakfast, breakfastHours, items(cellLines(column, 0.196, 0.365), 4)), meal('중식', lunchA, lunchHours, [...a, ...common]), meal('중식', lunchB, lunchHours, [...b, ...common]), meal('석식', dinner, dinnerHours, items(cellLines(column, 0.640, 0.813), 4))] };
    });
}

/** One bounded request; the caller owns scheduling, persistence and quota. No retries. */
export async function recognizeNamsanMeals(bytes: Uint8Array, week: MealWeek, fetcher: typeof fetch = fetch): Promise<Days> {
    datesFor(week);
    if (!(bytes instanceof Uint8Array) || bytes.byteLength < 24 || bytes.byteLength > MAX_IMAGE_BYTES || ![137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value) || Buffer.from(bytes.subarray(12, 16)).toString('ascii') !== 'IHDR') throw new Error('Vision image unsupported');
    const key = process.env.GOOGLE_CLOUD_VISION_API_KEY;
    if (!key) throw new Error('Vision not configured');
    let response: Response;
    try {
        response = await fetcher(VISION_URL, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000), headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ requests: [{ image: { content: Buffer.from(bytes).toString('base64') }, features: [{ type: 'DOCUMENT_TEXT_DETECTION' }], imageContext: { languageHints: ['ko'] } }] }) });
    } catch { throw new Error('Vision request failed'); }
    if (!response.ok || !response.body) throw new Error('Vision request failed');
    const declared = Number(response.headers.get('content-length'));
    if (declared > MAX_RESPONSE_BYTES) { await response.body.cancel().catch(() => undefined); throw new Error('Vision response too large'); }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            length += value.byteLength;
            if (length > MAX_RESPONSE_BYTES) throw new Error('Vision response too large');
            chunks.push(value);
        }
    } catch {
        await reader.cancel().catch(() => undefined);
        throw new Error('Vision response unavailable');
    } finally { reader.releaseLock(); }
    let result: unknown;
    try { result = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); } catch { throw new Error('Vision response invalid'); }
    const responses = list(object(result).responses);
    if (responses.length !== 1) throw new Error('Vision response invalid');
    const annotation = object(responses[0]);
    const page = object(list(object(annotation.fullTextAnnotation).pages)[0]);
    const dimensions = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (page.width !== dimensions.getUint32(16) || page.height !== dimensions.getUint32(20)) throw new Error('Vision image dimensions mismatch');
    return parseNamsanVision(annotation, week);
}
