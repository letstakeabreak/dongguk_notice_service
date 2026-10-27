const PRICE_NUMBER = '(?:[1-9]\\d{0,2}(?:,\\d{3})+|[1-9]\\d*)';
const ITEM_PRICE = new RegExp(`(^|[^\\d,.+\\-])((?:[￦₩]\\s*)?${PRICE_NUMBER}\\s*원|[￦₩]\\s*${PRICE_NUMBER})(?![\\d,])`, 'g');
const clean = (value: string) => value.replace(/\s+/g, ' ').trim();

/** Separate explicit per-item prices; shared DOM price cells stay the scraper's responsibility. */
export function parseMealItemPrices(lines: string[]): { items: string[]; itemPrices?: (string | null)[] } {
    const items: string[] = [];
    const itemPrices: (string | null)[] = [];
    let hasItemPrice = false;
    const menuLabel = (value: string) => {
        const name = clean(value.replace(/\([^)]*\)/g, ''));
        return /[가-힣A-Za-z]/.test(name) &&
            !/[:：]|^[-*]|원산지|휴무|휴게|운영|시간|안내|문의|추가|선택|옵션|할인|현금|카드|합계|가격|미정|한정판매/.test(name) &&
            !/[￦₩]|\d[\d,.]*\s*원/.test(value);
    };
    for (const line of lines) {
        const matches = [...line.matchAll(ITEM_PRICE)];
        if (matches.length === 1) {
            const match = matches[0];
            const start = match.index! + match[1].length;
            const before = line.slice(0, start).trim();
            const after = line.slice(start + match[2].length).trim();
            const amount = Number(match[2].replace(/[^\d]/g, ''));
            const price = amount.toLocaleString('ko-KR') + '원';
            if (amount > 0 && amount <= 50_000 && (!after || /^(?:\([^)]*\)\s*)+$/.test(after))) {
                if (menuLabel(before) && !/[\d+\-]$/.test(before)) {
                    items.push(clean([before, after].filter(Boolean).join(' ')));
                    itemPrices.push(price);
                    hasItemPrice = true;
                    continue;
                }
                // A following-line amount is usable only after an explicit item-price list
                // has begun, and only when its preceding line is a plain, unpriced menu.
                if (!before && !after && hasItemPrice && itemPrices.at(-1) === null && menuLabel(items.at(-1) || '')) {
                    itemPrices[itemPrices.length - 1] = price;
                    continue;
                }
            }
        }
        items.push(line);
        itemPrices.push(null);
    }
    return hasItemPrice ? { items, itemPrices } : { items };
}
