import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseMealHtml } from '../src/lib/MealScraper.ts';
import { parseMealContent, parseMealEmphasis } from '../src/lib/MealContent.ts';

const fixture = readFileSync(new URL('./fixtures/meals/2026-10-26.html', import.meta.url), 'utf8');
const meals = parseMealHtml(fixture, '2026-10-26');
const item = (text, price = null) => ({ kind: 'item', text, price });
const time = (timeType, text) => ({ kind: 'time', timeType, text });

test('the observed first-floor headings, break and changing service times retain their menu positions', () => {
    const first = meals.restaurants.find(restaurant => restaurant.id === 'sangrok-1f');
    const rice = first.meals.find(meal => meal.items.includes('****솥밥****'));
    const lines = parseMealContent(rice);
    assert.equal(lines.length, rice.items.length, 'hours metadata does not duplicate source rows');
    assert.deepEqual(lines.slice(0, 4), [
        { kind: 'heading', text: '솥밥' }, time('service', '10:30~18:30'),
        time('break', '15:00~16:00'), item('삼겹김치철판', '6,000원'),
    ]);
    const eleven = lines.findIndex(line => line.text === '11:00~18:30');
    assert.deepEqual(lines.slice(eleven - 1, eleven + 3), [
        item('참치마요솥밥', '5,500원'), time('service', '11:00~18:30'),
        item('철판돈가스', '7,000원'), item('낙지삼겹솥밥', '6,500원'),
    ]);
    const twelve = lines.findIndex(line => line.text === '12:00~18:30');
    assert.deepEqual(lines.slice(twelve, twelve + 2), [time('service', '12:00~18:30'), item('훈제연어솥밥', '7,000원')]);
    assert.deepEqual(lines.at(-1), item(rice.items.at(-1)), 'the full origin note survives');
    const noodle = first.meals.find(meal => meal.items.includes('****누들****'));
    assert.deepEqual(parseMealContent(noodle).slice(0, 4), [
        { kind: 'heading', text: '누들' }, time('service', '11:00~18:00'),
        time('break', '14:30~15:30'), item('꼬치어묵우동', '5,500원'),
    ]);
});

test('the limited-sale notice is classified once and food connector stars remain literal', () => {
    const all = meals.restaurants.flatMap(restaurant => restaurant.meals);
    const limited = all.find(meal => meal.items.includes('**12시부터 한정판매'));
    const lines = parseMealContent(limited);
    assert.equal(lines.length, limited.items.length);
    assert.deepEqual(lines.find(line => line.kind === 'time'), time('sale', '12시부터 한정판매'));
    const shared = all.find(meal => meal.items.includes('매콤제육덮밥*요구르트'));
    assert.ok(parseMealContent(shared).some(line => line.text === '매콤제육덮밥*요구르트' && line.kind === 'item'));
    assert.equal(shared.price, '￦4,500', 'shared price remains meal-level metadata');
    assert.deepEqual(parseMealEmphasis('매콤제육덮밥*요구르트'), [{ text: '매콤제육덮밥*요구르트', emphasis: 'none' }]);
    const branded = all.find(meal => meal.items.includes('-더진국-'));
    assert.ok(parseMealContent(branded).some(line => line.text === '-더진국-' && line.kind === 'item'));
});

test('metadata-only D-flex hours are added without mutating items or source metadata', () => {
    const meal = Object.freeze({
        items: Object.freeze(['제육볶음', '잡곡밥']),
        hours: Object.freeze(['17:00~19:00', 'Last Order18:30']),
    });
    assert.deepEqual(parseMealContent(meal), [
        time('service', '17:00~19:00'), time('last-order', '18:30'), item('제육볶음'), item('잡곡밥'),
    ]);
    assert.deepEqual(meal.items, ['제육볶음', '잡곡밥']);
    assert.deepEqual(meal.hours, ['17:00~19:00', 'Last Order18:30']);
});

test('metadata formatting variants do not duplicate inline hours and repeated source windows stay in order', () => {
    const meal = {
        items: ['오전 메뉴', '11:00~18:30', '점심 메뉴', '11:00~18:30', '(15:00~16:00 휴게시간)', 'Last Order18:00', '저녁 메뉴'],
        hours: ['운영시간: 11:00 ～ 18:30', '휴게시간: 15:00–16:00', 'Last Order 18:00', 'Last Order18:00'],
    };
    assert.deepEqual(parseMealContent(meal), [
        item('오전 메뉴'), time('service', '11:00~18:30'), item('점심 메뉴'),
        time('service', '11:00~18:30'), time('break', '15:00~16:00'), time('last-order', '18:00'), item('저녁 메뉴'),
    ]);
});

test('new service and sale times follow the same grammar without menu, restaurant or date lists', () => {
    assert.deepEqual(parseMealContent({
        items: ['***계절 코너***', '운영시간: 9:05 ～ 21:45', '(브레이크타임 14:05–15:25)', '**13시 25분부터 한정판매', '새 메뉴', '주문 마감 21:15'],
        hours: [],
    }), [
        { kind: 'heading', text: '계절 코너' }, time('service', '9:05 ～ 21:45'),
        time('break', '14:05–15:25'), time('sale', '13시 25분부터 한정판매'), item('새 메뉴'), time('last-order', '21:15'),
    ]);
    assert.deepEqual(parseMealContent({ items: ['배식시간 22:00~24:00', '**12:35 이후 판매시작**'], hours: [] }), [
        time('service', '22:00~24:00'), time('sale', '12:35 이후 판매시작'),
    ]);
});

test('prices remain aligned to original item indices across headings, hours and notes', () => {
    const meal = Object.freeze({
        items: Object.freeze(['****새 코너****', '10:45~16:20', '새 메뉴 A', '(원산지 안내)', '새 메뉴 B', '12:00~18:00']),
        itemPrices: Object.freeze([null, null, '6,300원', null, '7,400원', '8,000원']),
        hours: Object.freeze(['10:45~16:20']),
    });
    assert.deepEqual(parseMealContent(meal), [
        { kind: 'heading', text: '새 코너' }, time('service', '10:45~16:20'),
        item('새 메뉴 A', '6,300원'), item('(원산지 안내)'), item('새 메뉴 B', '7,400원'), item('12:00~18:00', '8,000원'),
    ]);
    assert.equal(meal.itemPrices[4], '7,400원');
    assert.equal(meal.items[0], '****새 코너****');
});

test('invalid clocks, mixed prose and unmatched markers stay verbatim instead of losing information', () => {
    const items = ['99:99~14:00', '11:00~25:00', '11:00부터 밥 제공', '**12시부터 메뉴 변경', '**12시부터 한정판매***', '****불균형***', '휴게시간 미정', '-더진국-'];
    assert.deepEqual(parseMealContent({ items, hours: [] }), items.map(text => item(text)));
});

test('balanced emphasis yields text-only tokens and supports the observed self-service marker', () => {
    assert.deepEqual(parseMealEmphasis('오늘 **신메뉴** / *자율배식*'), [
        { text: '오늘 ', emphasis: 'none' }, { text: '신메뉴', emphasis: 'strong' },
        { text: ' / ', emphasis: 'none' }, { text: '자율배식', emphasis: 'em' },
    ]);
    assert.deepEqual(parseMealEmphasis('****누들****'), [{ text: '누들', emphasis: 'strong' }]);
    assert.deepEqual(parseMealEmphasis('**안내**입니다'), [{ text: '안내', emphasis: 'strong' }, { text: '입니다', emphasis: 'none' }]);
    assert.deepEqual(parseMealEmphasis(''), []);
});

test('ambiguous asterisks and dish connectors are preserved, including non-Korean names and escaped markers', () => {
    for (const text of [
        '비빔밥*요구르트', '밥*요구르트 / 김치*단무지', 'A*B*C', 'ご飯*スープ*お茶',
        'cơm*canh*trà', '**미완성', '***안내**', '****', '***', '\\**강조**', '**강조\\**',
    ]) {
        assert.deepEqual(parseMealEmphasis(text), [{ text, emphasis: 'none' }], text);
    }
});

test('a literal food connector does not swallow later balanced emphasis on the same line', () => {
    for (const [marker, emphasis] of [['**', 'strong'], ['*', 'em']]) {
        assert.deepEqual(parseMealEmphasis(`비빔밥*요구르트 / ${marker}자율배식${marker}`), [
            { text: '비빔밥*요구르트 / ', emphasis: 'none' }, { text: '자율배식', emphasis },
        ]);
        assert.deepEqual(parseMealEmphasis(`밥*요구르트 / 김치*단무지 / ${marker}자율배식${marker}`), [
            { text: '밥*요구르트 / 김치*단무지 / ', emphasis: 'none' }, { text: '자율배식', emphasis },
        ]);
    }
});

test('HTML-like input remains literal text even inside emphasis tokens', () => {
    const text = '<img src=x onerror=alert(1)> **<script>alert(2)</script>**';
    assert.deepEqual(parseMealEmphasis(text), [
        { text: '<img src=x onerror=alert(1)> ', emphasis: 'none' },
        { text: '<script>alert(2)</script>', emphasis: 'strong' },
    ]);
    assert.deepEqual(parseMealContent({ items: [text], hours: [] }), [item(text)]);
});
