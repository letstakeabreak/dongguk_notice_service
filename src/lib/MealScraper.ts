import axios from 'axios';
import * as cheerio from 'cheerio';
import { parseMealItemPrices } from './MealPrices.ts';
import type { Meal, MealRestaurant, MealStatus, MealsSuccess, WeeklyMealDocument, WeeklyMealProvider } from '../types/meals';

export const MEAL_SOURCE_URL = 'https://dgucoop.dongguk.edu:44649/store/store.php?w=4';
const RESTAURANTS = [
    { id: 'sangrok-3f', name: '상록원3층식당' },
    { id: 'sangrok-2f', name: '상록원2층식당' },
    { id: 'sangrok-1f', name: '상록원1층식당(솥앤누들)' },
] as const;
const clean = (value: string) => value.replace(/\s+/g, ' ').trim();

export function seoulDate(now = new Date()): string {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
    return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)!.value).join('-');
}

export function validMealDate(value: string): boolean {
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00+09:00`)) && seoulDate(new Date(`${value}T00:00:00+09:00`)) === value;
}

export function weeklyMealResponse(document: WeeklyMealDocument, provider: WeeklyMealProvider, date: string, fetchedAt = new Date().toISOString()): MealsSuccess {
    if (!validMealDate(date) || !validMealDate(document.week.start) || !validMealDate(document.week.end) || document.week.end < document.week.start || Date.parse(document.week.end) - Date.parse(document.week.start) > 6 * 86_400_000) throw new Error('Invalid weekly meal date');
    const isInSourceWeek = date >= document.week.start && date <= document.week.end;
    const meals = isInSourceWeek && document.text?.status === 'ready' ? document.days?.find(day => day.date === date)?.meals ?? [] : [];
    const status = !isInSourceWeek ? 'unavailable' : meals.length && meals.every(meal => meal.status === 'closed') ? 'closed' : 'available';
    return {
        success: true, provider, status, campus: 'seoul', date,
        sourceDate: document.publishedDate, sourceDateLabel: document.title,
        sourceWeek: document.week, isInSourceWeek, sourceUrl: document.sourceUrl, fetchedAt,
        restaurants: [{
            id: provider, name: provider === 'namsan' ? '남산학사 식당' : 'D-flex',
            status, sourceStatus: 'available', meals, weeklyMenu: document,
        }],
    };
}

export function mealSourceUrl(date: string): string {
    if (!validMealDate(date)) throw new Error('Invalid meal date');
    const url = new URL(MEAL_SOURCE_URL);
    url.searchParams.set('l', '1');
    url.searchParams.set('sday', String(Date.parse(`${date}T00:00:00+09:00`) / 1000));
    url.searchParams.set('sdate', String(new Date(`${date}T00:00:00Z`).getUTCDay()));
    return url.href;
}

export function decodeMealHtml(bytes: Uint8Array, contentType = ''): string {
    const metadata = `${contentType} ${Buffer.from(bytes.subarray(0, 2048)).toString('latin1')}`;
    const charset = metadata.match(/charset\s*=\s*["']?([^\s"';/>]+)/i)?.[1];
    return new TextDecoder(charset?.toLowerCase() === 'utf-8' ? 'utf-8' : 'euc-kr').decode(bytes);
}

export function parseMealHtml(html: string, date: string, fetchedAt = new Date().toISOString()): MealsSuccess {
    const sourceUrl = mealSourceUrl(date);
    const $ = cheerio.load(html);
    $('script, style').remove();
    const sourceDateLabel = clean($('.menu_date').first().text());
    const label = sourceDateLabel.match(/^(\d{1,2})월\s*(\d{1,2})일$/);
    if (!label || `${label[1].padStart(2, '0')}-${label[2].padStart(2, '0')}` !== date.slice(5)) throw new Error('Meal source date mismatch');
    const sourceDays = [...new Set($('a[href*="sday="]').toArray().flatMap(element => {
        try {
            const url = new URL($(element).attr('href')!, MEAL_SOURCE_URL);
            if (url.origin !== new URL(MEAL_SOURCE_URL).origin || url.pathname !== '/store/store.php' || url.searchParams.get('w') !== '4') return [];
            const seconds = url.searchParams.get('sday') || '';
            if (!/^-?\d{1,12}$/.test(seconds)) return [];
            return [seoulDate(new Date(Number(seconds) * 1000))];
        } catch { return []; }
    }))].sort();
    if (sourceDays.length !== 7 || Date.parse(sourceDays[6]) - Date.parse(sourceDays[0]) !== 6 * 86_400_000) throw new Error('Meal source week unavailable');
    const sourceWeek = { start: sourceDays[0], end: sourceDays[6] };
    const isInSourceWeek = sourceDays.includes(date);
    let found = 0;
    const restaurants: MealRestaurant[] = RESTAURANTS.map(restaurant => {
        const heading = $('.menu_st').filter((_, element) => clean($(element).text()) === restaurant.name).first();
        const table = heading.closest('table').nextAll('table').first();
        if (!heading.length || !table.length) return { ...restaurant, status: 'unavailable', sourceStatus: 'unavailable', meals: [] };
        found++;
        const rows = table.children('tbody').children('tr');
        const bodyRows = rows.slice(1);
        if (bodyRows.length === 1 && clean(bodyRows.text()) === '휴무') return { ...restaurant, status: isInSourceWeek ? 'closed' : 'unavailable', sourceStatus: 'closed', meals: [] };
        const corners = rows.first().children('td, th').slice(1).toArray().map(element => clean($(element).text()));
        const meals: Meal[] = [];
        let period = '';
        bodyRows.each((_, row) => {
            const cells = $(row).children('td, th');
            const hasPeriod = !cells.first().hasClass('ft2');
            if (hasPeriod) period = clean(cells.first().text());
            if (!period || (!hasPeriod && !clean(cells.text()))) return;
            (hasPeriod ? cells.slice(1) : cells).each((index, cell) => {
                const content = $(cell).clone();
                const price = content.find('span').toArray().map(element => clean($(element).text())).find(value => /^[￦₩]\s*[\d,]+$/.test(value)) || null;
                if (price) content.find('span').filter((_, element) => clean($(element).text()) === price).remove();
                content.find('br').replaceWith('\n');
                content.find('tr').append('\n');
                const sourceItems = content.text().split('\n').map(clean).filter(Boolean);
                const { items, itemPrices } = parseMealItemPrices(sourceItems);
                if (!items.length && index >= corners.length) return;
                const status: MealStatus = items.length ? items.every(item => item === '휴무') ? 'closed' : 'available' : 'unavailable';
                meals.push({ period, corner: corners[index] || corners[0] || '', status, items, ...(itemPrices ? { itemPrices } : {}), price, hours: items.filter(item => /\d{1,2}:\d{2}\s*[~～-]\s*\d{1,2}:\d{2}|\d{1,2}시부터/.test(item)) });
            });
        });
        const sourceStatus: MealStatus = meals.some(meal => meal.status === 'available') ? 'available' : meals.length && meals.every(meal => meal.status === 'closed') ? 'closed' : 'unavailable';
        return { ...restaurant, status: isInSourceWeek ? sourceStatus : 'unavailable', sourceStatus, meals: isInSourceWeek ? meals : [] };
    });
    if (!found) throw new Error('Meal restaurant markup missing');
    const status = restaurants.some(restaurant => restaurant.status === 'available') ? 'available' : restaurants.every(restaurant => restaurant.status === 'closed') ? 'closed' : 'unavailable';
    return { success: true, status, campus: 'seoul', date, sourceDate: date, sourceDateLabel, sourceWeek, isInSourceWeek, sourceUrl, fetchedAt, restaurants };
}

export class MealScraper {
    public async fetchMeals(date = seoulDate()): Promise<MealsSuccess> {
        const { data, headers } = await axios.get<ArrayBuffer>(mealSourceUrl(date), {
            timeout: 10_000,
            maxRedirects: 0,
            maxContentLength: 2 * 1024 * 1024,
            responseType: 'arraybuffer',
            headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.dongguk.edu/' },
        });
        return parseMealHtml(decodeMealHtml(new Uint8Array(data), String(headers['content-type'] || '')), date);
    }
}
