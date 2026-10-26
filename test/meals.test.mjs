import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import axios from 'axios';
import * as cheerio from 'cheerio';
import { MealScraper, MEAL_SOURCE_URL, decodeMealHtml, mealSourceUrl, parseMealHtml, seoulDate, validMealDate, weeklyMealResponse } from '../src/lib/MealScraper.ts';

const fixture = date => readFileSync(new URL(`./fixtures/meals/${date}.html`, import.meta.url), 'utf8');
const fetchedAt = '2026-10-25T12:00:00.000Z';

test('Korean local dates change at UTC 15:00 and invalid calendar dates are rejected', () => {
    assert.equal(seoulDate(new Date('2026-10-25T14:59:59Z')), '2026-10-25');
    assert.equal(seoulDate(new Date('2026-10-25T15:00:00Z')), '2026-10-26');
    assert.equal(validMealDate('2028-02-29'), true);
    for (const value of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-1-1', '../2026-10-25']) assert.equal(validMealDate(value), false);
    const url = new URL(mealSourceUrl('2026-10-31'));
    assert.equal(url.origin, new URL(MEAL_SOURCE_URL).origin);
    assert.equal(url.searchParams.get('sdate'), '6');
    assert.equal(seoulDate(new Date(Number(url.searchParams.get('sday')) * 1000)), '2026-10-31');
});

test('legacy Korean menu encoding is decoded before parsing', () => {
    assert.equal(decodeMealHtml(Buffer.from('bbf3b7cfbff8', 'hex'), 'text/html'), '상록원');
    assert.equal(decodeMealHtml(Buffer.from('<meta charset="utf-8">상록원')), '<meta charset="utf-8">상록원');
});

test('Sunday fixture preserves explicit closure and excludes the Ilsan restaurant', () => {
    const response = parseMealHtml(fixture('2026-10-25'), '2026-10-25', fetchedAt);
    assert.equal(response.status, 'closed');
    assert.equal(response.fetchedAt, fetchedAt);
    assert.deepEqual(response.sourceWeek, { start: '2026-10-25', end: '2026-10-31' });
    assert.equal(response.isInSourceWeek, true);
    assert.equal(response.restaurants.length, 3);
    assert.ok(response.restaurants.every(restaurant => restaurant.status === 'closed' && restaurant.meals.length === 0));
    assert.ok(response.restaurants.every(restaurant => restaurant.name.startsWith('상록원')));
});

test('Monday fixture preserves original dishes, standalone and inline prices, origin notes and limited-sale time', () => {
    const response = parseMealHtml(fixture('2026-10-26'), '2026-10-26', fetchedAt);
    const third = response.restaurants.find(restaurant => restaurant.id === 'sangrok-3f');
    const lunch = third.meals.find(meal => meal.period === '중식' && meal.corner === '집밥');
    assert.equal(lunch.items[0], '차돌순두부찌개(뚝)');
    assert.ok(lunch.items.includes('(소:미국산,호주산)'));
    assert.equal(lunch.price, '￦7,000');
    assert.deepEqual(lunch.hours, []);
    assert.ok(third.meals.find(meal => meal.corner === '한그릇(한정판매)' && meal.period === '중식').hours.includes('**12시부터 한정판매'));
    assert.equal(third.meals.find(meal => meal.corner === '한그릇(한정판매)' && meal.period === '석식').status, 'unavailable');
    const second = response.restaurants.find(restaurant => restaurant.id === 'sangrok-2f');
    const western = second.meals.find(meal => meal.period === '중식' && meal.corner === '양식코너');
    assert.equal(western.price, null);
    assert.ok(western.items.some(item => item.includes('6500원')));
    assert.ok(western.hours.includes('11:30~14:00'));
    assert.ok(response.restaurants.find(restaurant => restaurant.id === 'sangrok-1f').meals.some(meal => meal.items.includes('꼬치어묵우동 5,500원')));
});

test('Saturday fixture does not infer every restaurant is closed from the weekend', () => {
    const response = parseMealHtml(fixture('2026-10-31'), '2026-10-31', fetchedAt);
    assert.equal(response.status, 'available');
    assert.equal(response.restaurants[0].status, 'available');
    assert.equal(response.restaurants[0].meals[0].items[0], '쇠고기국밥(뚝)');
    assert.equal(response.restaurants[1].status, 'closed');
    assert.equal(response.restaurants[2].status, 'closed');
});

test('a future date outside official navigation is unavailable even if the source prints closure', () => {
    const response = parseMealHtml(fixture('2026-11-02'), '2026-11-02', fetchedAt);
    assert.equal(response.isInSourceWeek, false);
    assert.equal(response.status, 'unavailable');
    assert.ok(response.restaurants.every(restaurant => restaurant.status === 'unavailable' && restaurant.sourceStatus === 'closed' && restaurant.meals.length === 0));
});

test('source navigation dates remain authoritative across a year boundary', () => {
    const $ = cheerio.load(fixture('2026-10-25'));
    $('.menu_date').text('1월 01일');
    $('a[href*="sday="]').each((index, element) => {
        const instant = new Date(Date.parse('2026-12-27T00:00:00+09:00') + index * 86_400_000);
        $(element).attr('href', mealSourceUrl(seoulDate(instant)));
    });
    const response = parseMealHtml($.html(), '2027-01-01', fetchedAt);
    assert.deepEqual(response.sourceWeek, { start: '2026-12-27', end: '2027-01-02' });
    assert.equal(response.isInSourceWeek, true);
    assert.throws(() => parseMealHtml(fixture('2026-10-26'), '2026-10-27'), /date mismatch/);
    assert.throws(() => parseMealHtml('<h1>Please prove that you are human.</h1>', '2026-10-25'), /date mismatch/);
});

test('fetches one fixed official source with bounded bytes, redirects and timeout', async t => {
    const get = t.mock.method(axios, 'get', async (url, options) => {
        assert.equal(url, mealSourceUrl('2026-10-26'));
        assert.equal(options.timeout, 10_000);
        assert.equal(options.maxRedirects, 0);
        assert.equal(options.maxContentLength, 2 * 1024 * 1024);
        assert.equal(options.responseType, 'arraybuffer');
        return { data: Buffer.from(fixture('2026-10-26')), headers: { 'content-type': 'text/html; charset=utf-8' } };
    });
    assert.equal((await new MealScraper().fetchMeals('2026-10-26')).restaurants[0].status, 'available');
    assert.equal(get.mock.callCount(), 1);
});

function routeWith(fetchMeals, fetchWeeklyMealDocument = async () => { throw new Error('Unexpected weekly request'); }) {
    const source = readFileSync(new URL('../src/app/api/meals/route.ts', import.meta.url), 'utf8');
    const compiled = { exports: {} };
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    vm.runInNewContext(js, { module: compiled, exports: compiled.exports, URL, Date, console: { error() {} }, require(name) {
        if (name === 'next/server') return { NextResponse: { json: (body, options) => Response.json(body, options) } };
        if (name === '@/lib/MealScraper') return { MealScraper: class { fetchMeals = fetchMeals; }, MEAL_SOURCE_URL, mealSourceUrl, seoulDate, validMealDate, weeklyMealResponse };
        if (name === '@/lib/WeeklyMealText') return { fetchWeeklyMealWithText: fetchWeeklyMealDocument };
        if (name === '@/lib/MealDocumentStore') return { getMealDocumentStore: () => ({ async getOrRefresh(provider, date, loader) {
            return { document: await loader(), fetchedAt, lastCheckedAt: fetchedAt, stale: false, refreshError: false };
        } }) };
        throw new Error(`Unexpected import ${name}`);
    } });
    return compiled.exports;
}

test('API rejects invalid dates without upstream requests and exposes upstream failure explicitly', async () => {
    let calls = 0;
    const route = routeWith(async () => { calls++; throw new Error('Fixture timeout'); });
    const invalid = await route.GET(new Request('http://localhost/api/meals?date=2026-02-30'));
    assert.equal(invalid.status, 400);
    assert.equal(calls, 0);
    const failure = await route.GET(new Request('http://localhost/api/meals?date=2026-10-25'));
    const body = await failure.json();
    assert.equal(failure.status, 502);
    assert.equal(body.status, 'error');
    assert.equal(body.success, false);
    assert.equal(body.sourceWeek, null);
    assert.deepEqual(body.restaurants, []);
    assert.equal(calls, 1);
});

test('meal source selection rejects unsupported or ambiguous input before upstream access', async () => {
    let calls = 0;
    const fail = async () => { calls++; throw new Error('Unexpected request'); };
    const route = routeWith(fail, fail);
    for (const query of ['source=all', 'source=', 'source=unknown', 'source=namsan&source=dflex', 'source=dflex&date=2026-10-26&date=2026-10-27', 'source=namsan&date=2026-02-30']) {
        const response = await route.GET(new Request(`https://app.test/api/meals?${query}`));
        assert.equal(response.status, 400);
        assert.equal(response.headers.get('cache-control'), 'no-store');
    }
    assert.equal(calls, 0);
});

const weeklyDocument = {
    title: '2026.10.26~10.30 주간 식단', publishedDate: '2026-10-23',
    week: { start: '2026-10-26', end: '2026-10-30' },
    sourceUrl: 'https://www.dongguk.edu/article/FOODDFLEX/detail/26766712',
    images: [{ url: 'https://www.dongguk.edu/cmmn/fileView?path=/ckeditor//FOODDFLEX&physical=1792713433231.png&contentType=image', alt: '주간 식단표' }],
    attachments: [],
};

test('weekly menu availability reflects the published period without inventing weekend closure', () => {
    const current = weeklyMealResponse(weeklyDocument, 'dflex', '2026-10-26', fetchedAt);
    assert.equal(current.isInSourceWeek, true);
    assert.equal(current.status, 'available');
    assert.equal(current.sourceDate, '2026-10-23');
    assert.equal(current.restaurants[0].weeklyMenu.images[0].url, weeklyDocument.images[0].url);
    assert.deepEqual(current.restaurants[0].meals, []);
    for (const date of ['2026-10-25', '2026-10-31', '2027-01-01']) {
        const response = weeklyMealResponse(weeklyDocument, 'dflex', date, fetchedAt);
        assert.equal(response.isInSourceWeek, false);
        assert.equal(response.status, 'unavailable');
        assert.equal(response.restaurants[0].status, 'unavailable');
        assert.equal(response.restaurants[0].weeklyMenu.title, weeklyDocument.title, 'the latest document remains explicitly dated reference material');
    }
    assert.throws(() => weeklyMealResponse({ ...weeklyDocument, week: { start: '2026-10-26', end: '2026-11-02' } }, 'dflex', '2026-10-26'), /Invalid weekly meal date/);
});

test('weekly text serves only the selected date and never leaks dishes outside its published period', () => {
    const meal = { period: '중식', corner: 'A', status: 'available', items: ['제육볶음비빔밥'], price: '6,500원', hours: ['11:30~14:00'] };
    const document = { ...weeklyDocument, text: { status: 'ready', method: 'pdf-text', fingerprint: 'a'.repeat(64) }, days: [
        { date: '2026-10-26', meals: [{ ...meal, items: ['월요일 메뉴'] }] }, { date: '2026-10-27', meals: [meal] },
    ] };
    assert.deepEqual(weeklyMealResponse(document, 'dflex', '2026-10-27').restaurants[0].meals, [meal]);
    assert.deepEqual(weeklyMealResponse(document, 'dflex', '2026-10-31').restaurants[0].meals, []);
    assert.deepEqual(weeklyMealResponse({ ...document, text: { ...document.text, status: 'unavailable' } }, 'dflex', '2026-10-27').restaurants[0].meals, []);
});

test('each weekly provider fetches only its own document and keeps source failures explicit', async () => {
    const selected = [];
    const route = routeWith(async () => { throw new Error('Sangrok must not be requested'); }, async (provider, date) => {
        selected.push([provider, date]);
        return weeklyDocument;
    });
    for (const provider of ['namsan', 'dflex']) {
        const response = await route.GET(new Request(`https://app.test/api/meals?source=${provider}&date=2026-10-26`));
        assert.equal(response.status, 200);
        assert.match(response.headers.get('cache-control'), /s-maxage=300/);
        const payload = await response.json();
        assert.equal(payload.provider, provider);
        assert.equal(payload.restaurants.length, 1);
        assert.equal(payload.restaurants[0].id, provider);
    }
    assert.deepEqual(selected, [['namsan', '2026-10-26'], ['dflex', '2026-10-26']]);
    const failing = routeWith(async () => { throw new Error('Unexpected daily source'); }, async () => { throw new Error('Upstream timeout'); });
    const failure = await failing.GET(new Request('https://app.test/api/meals?source=namsan&date=2026-10-26'));
    assert.equal(failure.status, 502);
    assert.equal(failure.headers.get('cache-control'), 'no-store');
    assert.equal((await failure.json()).success, false);
});
