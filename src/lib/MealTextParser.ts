import type { Meal, MealWeek, WeeklyMealDocument } from '../types/meals';

export interface MealTextRun { text: string; x: number; y: number; width: number }
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();

function lines(runs: MealTextRun[]): { text: string; y: number; runs: MealTextRun[] }[] {
    const rows: MealTextRun[][] = [];
    for (const run of [...runs].sort((a, b) => b.y - a.y || a.x - b.x)) {
        const row = rows.find(items => Math.abs(items[0].y - run.y) < 1.5);
        if (row) row.push(run); else rows.push([run]);
    }
    return rows.map(row => ({ text: clean(row.sort((a, b) => a.x - b.x).map(run => run.text).join('')), y: row[0].y, runs: row }));
}

export function mealWeekDates(week: MealWeek): string[] {
    const start = Date.parse(week.start);
    const days = (Date.parse(week.end) - start) / 86_400_000 + 1;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(week.start) || !Number.isInteger(days) || days < 1 || days > 7 ||
        new Date(start).toISOString().slice(0, 10) !== week.start) throw new Error('Invalid meal period');
    return Array.from({ length: days }, (_, day) => new Date(start + day * 86_400_000).toISOString().slice(0, 10));
}

/** Read only the validated D-flex five-column template. A changed layout falls back to the original. */
export function parseDflexMealRuns(input: MealTextRun[], week: MealWeek): NonNullable<WeeklyMealDocument['days']> {
    const dates = mealWeekDates(week);
    if (dates.length !== 5 || input.length > 2000 || input.some(run => !Number.isFinite(run.x) || !Number.isFinite(run.y) || !Number.isFinite(run.width) || run.width < 0)) throw new Error('Unsupported meal table');
    const runs = input.filter(run => run.text.trim());
    const header = lines(runs).find(row => (row.text.match(/\d{1,2}월\s*\d{1,2}일/g) || []).length === dates.length);
    if (!header) throw new Error('Meal dates missing');
    const headerGroups: MealTextRun[][] = [];
    for (const run of header.runs) {
        const group = headerGroups.at(-1);
        if (group && run.x - (group.at(-1)!.x + group.at(-1)!.width) < 30) group.push(run);
        else headerGroups.push([run]);
    }
    if (headerGroups.length !== dates.length) throw new Error('Meal date columns missing');
    const centers = headerGroups.map((group, index) => {
        const label = group.map(run => run.text).join('').replace(/\s/g, '');
        const expected = `${Number(dates[index].slice(5, 7))}월${Number(dates[index].slice(8))}일`;
        if (label !== expected) throw new Error('Meal date mismatch');
        return (group[0].x + group.at(-1)!.x + group.at(-1)!.width) / 2;
    });
    const spacing = (centers[4] - centers[0]) / 4;
    if (spacing < 50 || centers.slice(1).some((center, index) => Math.abs(center - centers[index] - spacing) > spacing * 0.1)) throw new Error('Meal columns changed');
    const left = centers[0] - spacing / 2;
    const right = centers[4] + spacing / 2;
    const weekdays = runs.filter(run => run.y < header.y && run.y > header.y - 40 && /^(월|화|수|목|금|토|일)요일$/.test(run.text));
    if (weekdays.length !== 5 || weekdays.sort((a, b) => a.x - b.x).some((run, index) => run.text !== '일월화수목금토'[new Date(dates[index]).getUTCDay()] + '요일' || Math.abs(run.x + run.width / 2 - centers[index]) > spacing / 4)) throw new Error('Meal weekdays mismatch');
    const labels = runs.filter(run => run.x < left && run.y < header.y - 40);
    const prices = lines(labels.filter(run => /^[\d,]+$|^원$/.test(run.text))).flatMap(row => {
        if (!row.text.includes('원')) return [];
        const price = row.text.match(/^([1-9]\d{0,2}(?:,\d{3})*|[1-9]\d{2,4})원$/);
        if (!price) throw new Error('Invalid meal prices');
        return [{ y: row.y, price: price[1] + '원' }];
    });
    if (prices.length !== 3 || prices.some(row => Number(row.price.replace(/\D/g, '')) > 50_000)) throw new Error('Meal prices missing');
    const [a, b, dinner] = prices;
    const upper = a.y + (a.y - b.y) / 2;
    const middle = (a.y + b.y) / 2;
    const lower = (b.y + dinner.y) / 2;
    const bottom = dinner.y - (b.y - dinner.y) / 2;
    if (!(header.y > upper && upper > middle && middle > lower && lower > bottom) ||
        !labels.some(run => run.text === 'A' && run.y < upper && run.y > middle) ||
        !labels.some(run => run.text === 'B' && run.y < middle && run.y > lower) ||
        !labels.some(run => run.text === '중식' && run.y < upper && run.y > lower) ||
        !labels.some(run => run.text === '석식' && run.y < lower && run.y > bottom)) throw new Error('Meal sections changed');
    const hoursIn = (top: number, end: number) => {
        const text = lines(labels.filter(run => run.x < left - spacing / 2 && run.y < top && run.y > end)).map(row => row.text).join('').replace(/\s/g, '');
        const hours = text.match(/\d{1,2}:\d{2}[~～-]\d{1,2}:\d{2}/)?.[0];
        if (!hours) throw new Error('Meal hours missing');
        const lastOrder = text.match(/LastOrder\d{1,2}:\d{2}/i)?.[0];
        return [hours, ...(lastOrder ? [lastOrder.replace(/LastOrder/i, 'Last Order ')] : [])];
    };
    const lunchHours = hoursIn(upper, lower);
    const dinnerHours = hoursIn(lower, bottom);
    const footer = runs.find(run => /알레르기/.test(run.text) && run.y < dinner.y);
    if (!footer || footer.y >= bottom || runs.some(run => run.x + run.width / 2 >= left && run.x + run.width / 2 <= right &&
        run.y < Math.min(...weekdays.map(day => day.y)) - 2 && run.y > footer.y + 2 && (run.y >= upper || run.y <= bottom))) throw new Error('Unassigned meal text outside sections');
    const body = runs.filter(run => run.x + run.width / 2 >= left && run.x + run.width / 2 <= right && run.y < upper && run.y > bottom);
    const columnFor = (run: MealTextRun) => centers.reduce((nearest, center, index) => Math.abs(center - run.x - run.width / 2) < Math.abs(centers[nearest] - run.x - run.width / 2) ? index : nearest, 0);
    if (body.some(run => {
        const day = columnFor(run);
        const cellLeft = day === 0 ? left : (centers[day - 1] + centers[day]) / 2;
        const cellRight = day === 4 ? right : (centers[day] + centers[day + 1]) / 2;
        return run.x < cellLeft - 2 || run.x + run.width > cellRight + 2;
    })) throw new Error('Meal text crosses column');
    const sections = [
        { top: upper, bottom: middle, period: '중식', corner: '일반식 · A코너', price: a.price, hours: lunchHours },
        { top: middle, bottom: lower, period: '중식', corner: '특별식 · B코너', price: b.price, hours: lunchHours },
        { top: lower, bottom, period: '석식', corner: '', price: dinner.price, hours: dinnerHours },
    ];
    return dates.map((date, day) => ({ date, meals: sections.map(section => {
        const cell = body.filter(run => run.y < section.top && run.y >= section.bottom && columnFor(run) === day);
        const items = lines(cell).map(row => row.text).filter(Boolean);
        if (!items.length || items.length > 15 || items.some(item => item.length > 150 || /[\u0000-\u001f\ufffd]/.test(item))) throw new Error('Meal cell incomplete');
        return { period: section.period, corner: section.corner, status: items.every(item => item === '휴무') ? 'closed' : 'available', items, price: section.price, hours: section.hours } satisfies Meal;
    }) }));
}
