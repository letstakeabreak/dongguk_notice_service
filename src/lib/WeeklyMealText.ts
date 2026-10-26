import { createHash } from 'node:crypto';
import { fetchWeeklyMealDocument } from './WeeklyMealSource';
import { fetchUniversityAttachment } from './RequestSecurity';
import { fetchMealImage } from './MealMedia';
import { parseDflexMealRuns } from './MealTextParser';
import { recognizeNamsanMeals } from './MealVision';
import { getMealDocumentStore } from './MealDocumentStore';
import type { MealWeek, WeeklyMealDocument, WeeklyMealProvider } from '../types/meals';

const MAX_TEXT_SOURCE_BYTES = 4 * 1024 * 1024;

async function sourceBytes(response: Response): Promise<Uint8Array> {
    if (!response.body || Number(response.headers.get('content-length')) > MAX_TEXT_SOURCE_BYTES) {
        await response.body?.cancel();
        throw new Error('Meal text source too large');
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > MAX_TEXT_SOURCE_BYTES) throw new Error('Meal text source too large');
            chunks.push(value);
        }
        if (!size) throw new Error('Empty meal text source');
        return Buffer.concat(chunks);
    } catch (error) { await reader.cancel(); throw error; }
}

export async function extractDflexPdf(bytes: Uint8Array, week: MealWeek): Promise<NonNullable<WeeklyMealDocument['days']>> {
    if (!bytes.length || bytes.length > MAX_TEXT_SOURCE_BYTES || Buffer.from(bytes.subarray(0, 5)).toString('ascii') !== '%PDF-') throw new Error('Invalid meal PDF');
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: false, useWasm: false, disableFontFace: true, stopAtErrors: true });
    const timer = setTimeout(() => { void task.destroy(); }, 10_000);
    try {
        const pdf = await task.promise;
        if (pdf.numPages !== 1) throw new Error('Unsupported meal PDF pages');
        const page = await pdf.getPage(1);
        const content = await page.getTextContent();
        return parseDflexMealRuns(content.items.flatMap(item => 'str' in item ? [{ text: item.str, x: item.transform[4], y: item.transform[5], width: item.width }] : []), week);
    } finally { clearTimeout(timer); await task.destroy(); }
}

export async function fetchWeeklyMealWithText(provider: WeeklyMealProvider, date: string, previous?: WeeklyMealDocument): Promise<WeeklyMealDocument> {
    const document = await fetchWeeklyMealDocument(provider, date);
    const method = provider === 'dflex' ? 'pdf-text' : 'google-vision';
    const pdf = document.attachments[0];
    let bytes: Uint8Array | null;
    try {
        bytes = provider === 'dflex'
            ? pdf ? await sourceBytes(await fetchUniversityAttachment(pdf.url)) : null
            : await sourceBytes(await fetchMealImage(provider, document.images[0].url));
    } catch {
        return { ...document, text: { status: 'unavailable', method, fingerprint: createHash('sha256').update(JSON.stringify(document)).digest('hex'), reason: 'text-source-unavailable' } };
    }
    const fingerprint = createHash('sha256').update(bytes ?? JSON.stringify(document)).digest('hex');
    const sameDocument = previous?.sourceUrl === document.sourceUrl && previous.week.start === document.week.start && previous.week.end === document.week.end;
    if (sameDocument && previous.text?.fingerprint === fingerprint && previous.text.status === 'ready') {
        return { ...document, days: previous.days, text: previous.text };
    }
    if (!bytes || (provider === 'namsan' && !process.env.GOOGLE_CLOUD_VISION_API_KEY)) {
        return { ...document, text: { status: provider === 'namsan' ? 'pending' : 'unavailable', method, fingerprint, reason: provider === 'namsan' ? 'ocr-not-configured' : 'pdf-missing' } };
    }
    try {
        if (provider === 'namsan' && !await getMealDocumentStore().reserveOcrRequest()) {
            return { ...document, text: { status: 'pending', method, fingerprint, reason: 'ocr-monthly-limit' } };
        }
        const days = provider === 'dflex' ? await extractDflexPdf(bytes, document.week) : await recognizeNamsanMeals(bytes, document.week);
        return { ...document, days, text: { status: 'ready', method, fingerprint } };
    } catch {
        // A changed or unreadable table must not reuse dishes from a different version.
        return { ...document, text: { status: 'unavailable', method, fingerprint, reason: 'text-validation-failed' } };
    }
}
