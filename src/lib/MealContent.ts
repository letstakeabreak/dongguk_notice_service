import type { Meal } from '../types/meals';

export type MealContentLine =
    | { kind: 'heading'; text: string }
    | { kind: 'time'; timeType: 'service' | 'break' | 'last-order' | 'sale'; text: string }
    | { kind: 'item'; text: string; price: string | null };
export type MealEmphasisPart = { text: string; emphasis: 'none' | 'strong' | 'em' };

const CLOCK = '(?:[01]?\\d|2[0-3]):[0-5]\\d';
const RANGE = `(${CLOCK}\\s*[~～–—-]\\s*(?:${CLOCK}|24:00))`;
const SERVICE = new RegExp(`^(?:(?:운영|영업|배식)\\s*시간\\s*[:：]?\\s*)?${RANGE}$`);
const BREAK_BEFORE = new RegExp(`^(?:휴게\\s*시간|휴게|브레이크\\s*타임)\\s*[:：]?\\s*${RANGE}$`);
const BREAK_AFTER = new RegExp(`^${RANGE}\\s*(?:휴게\\s*시간|휴게|브레이크\\s*타임)$`);
const LAST_ORDER = new RegExp(`^(?:Last\\s*Order|라스트\\s*오더|마지막\\s*주문|주문\\s*마감)\\s*[:：]?\\s*(${CLOCK})$`, 'i');
const SALE = new RegExp(`^(?:판매\\s*안내\\s*[:：]?\\s*)?(?:${CLOCK}|(?:[01]?\\d|2[0-3])시(?:\\s*[0-5]?\\d분)?)\\s*(?:부터|이후)\\s*(?:한정\\s*판매|판매\\s*시작)(?:\\s*\\([^()*]*\\))?$`);

function headingText(text: string): string | null {
    const match = text.trim().match(/^(\*{3,})([^*](?:.*?[^*])?)\1$/);
    return match?.[2].trim() || null;
}

function wholeEmphasisText(text: string): string {
    const match = text.match(/^(\*{1,2})([^*](?:.*?[^*])?)\1$/);
    return match ? match[2].trim() : text;
}

function parseTime(text: string): Extract<MealContentLine, { kind: 'time' }> | null {
    const value = wholeEmphasisText(text.trim());
    // The observed sales notice has an opening emphasis marker without a closing one.
    const sale = value.replace(/^\*{2,}\s*(?=[^*]*$)/, '').trim();
    if (SALE.test(sale)) return { kind: 'time', timeType: 'sale', text: sale };
    const bare = value.startsWith('(') && value.endsWith(')') ? value.slice(1, -1).trim() : value;
    const pause = bare.match(BREAK_BEFORE) ?? bare.match(BREAK_AFTER);
    if (pause) return { kind: 'time', timeType: 'break', text: pause[1] };
    const lastOrder = bare.match(LAST_ORDER);
    if (lastOrder) return { kind: 'time', timeType: 'last-order', text: lastOrder[1] };
    const service = bare.match(SERVICE);
    return service ? { kind: 'time', timeType: 'service', text: service[1] } : null;
}

function contentLine(text: string, price: string | null): MealContentLine {
    if (price !== null) return { kind: 'item', text, price };
    const heading = headingText(text);
    const time = parseTime(heading ?? text);
    return time ?? (heading ? { kind: 'heading', text: heading } : { kind: 'item', text, price: null });
}

function lineKey(line: MealContentLine): string {
    const text = line.text.replace(/\s+/g, '').replace(/[~～–—]/g, '-');
    return line.kind === 'time' ? `${line.kind}:${line.timeType}:${text}` : `${line.kind}:${text}`;
}

/** Build display rows without moving the source's time changes away from their menus. */
export function parseMealContent(meal: Pick<Meal, 'items' | 'itemPrices' | 'hours'>): MealContentLine[] {
    const items = meal.items.map((text, index) => contentLine(text, meal.itemPrices?.[index] ?? null));
    const present = new Set(items.map(lineKey));
    const metadata: MealContentLine[] = [];
    for (const hour of meal.hours) {
        const line = contentLine(hour, null);
        const key = lineKey(line);
        if (present.has(key)) continue;
        metadata.push(line);
        present.add(key);
    }
    return [...metadata, ...items];
}

/** Return text-only emphasis tokens. Render tokens with React text nodes, never raw HTML. */
export function parseMealEmphasis(text: string): MealEmphasisPart[] {
    const heading = headingText(text);
    if (heading) return [{ text: heading, emphasis: 'strong' }];
    const parts: MealEmphasisPart[] = [];
    const markers = /(\*\*|\*)([^*\n]+?)\1/g;
    let cursor = 0;
    let match: RegExpExecArray | null;
    while ((match = markers.exec(text))) {
        const index = match.index;
        const marker = match[1];
        const end = index + match[0].length;
        const before = text[index - 1] || '';
        const after = text[end] || '';
        const closingBefore = text[end - marker.length - 1] || '';
        if (!match[2].trim() || /[*\\]/.test(before) || after === '*' || closingBefore === '\\' ||
            marker === '*' && (/[\p{L}\p{N}]/u.test(before) || /[\p{L}\p{N}]/u.test(after))) {
            // A literal connector can otherwise consume the next valid opening marker.
            markers.lastIndex = index + marker.length;
            continue;
        }
        if (index > cursor) parts.push({ text: text.slice(cursor, index), emphasis: 'none' });
        parts.push({ text: match[2], emphasis: marker === '**' ? 'strong' : 'em' });
        cursor = end;
    }
    if (cursor < text.length) parts.push({ text: text.slice(cursor), emphasis: 'none' });
    return parts;
}
