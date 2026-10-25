import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import axios from 'axios';
import * as cheerio from 'cheerio';
import { MealScraper, MEAL_SOURCE_URL, decodeMealHtml, mealSourceUrl, parseMealHtml, seoulDate, validMealDate } from '../src/lib/MealScraper.ts';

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

function routeWith(fetchMeals) {
    const source = readFileSync(new URL('../src/app/api/meals/route.ts', import.meta.url), 'utf8');
    const module = { exports: {} };
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    vm.runInNewContext(js, { module, exports: module.exports, URL, Date, console: { error() {} }, require(name) {
        if (name === 'next/server') return { NextResponse: { json: (body, options) => Response.json(body, options) } };
        if (name === '@/lib/MealScraper') return { MealScraper: class { fetchMeals = fetchMeals; }, MEAL_SOURCE_URL, mealSourceUrl, seoulDate, validMealDate };
        throw new Error(`Unexpected import ${name}`);
    } });
    return module.exports;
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
