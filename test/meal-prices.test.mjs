import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMealItemPrices } from '../src/lib/MealPrices.ts';

test('new menu names and changing prices are separated without a restaurant or menu catalogue', () => {
    const first = parseMealItemPrices(['새로운 덮밥 7,300원', '신메뉴 Noodle ₩6900', '계절 우동 6400원(한정판매)']);
    assert.deepEqual(first, {
        items: ['새로운 덮밥', '신메뉴 Noodle', '계절 우동 (한정판매)'],
        itemPrices: ['7,300원', '6,900원', '6,400원'],
    });
    const revised = parseMealItemPrices(['계절 우동 7200원(한정판매)', '새로운 덮밥 8,100원', '신메뉴 Noodle ￦6,300']);
    assert.deepEqual(revised, {
        items: ['계절 우동 (한정판매)', '새로운 덮밥', '신메뉴 Noodle'],
        itemPrices: ['7,200원', '8,100원', '6,300원'],
    });
});

test('the observed source formats preserve parenthetical origins and sale notes with aligned prices', () => {
    assert.deepEqual(parseMealItemPrices([
        '11:30~14:00', '통등심돈까스(돼지:국내산)6000원',
        '치즈오븐파스타 6500원(한정판매)', '왕새우 2마리 5,800원',
    ]), {
        items: ['11:30~14:00', '통등심돈까스(돼지:국내산)', '치즈오븐파스타 (한정판매)', '왕새우 2마리'],
        itemPrices: [null, '6,000원', '6,500원', '5,800원'],
    });
});

test('a following-line amount needs an earlier explicit item price and a plain unpriced menu label', () => {
    assert.deepEqual(parseMealItemPrices(['새 메뉴 A 6,200원', '새 메뉴 B', '7,400원']), {
        items: ['새 메뉴 A', '새 메뉴 B'], itemPrices: ['6,200원', '7,400원'],
    });
    for (const lines of [['새 메뉴', '7,400원'], ['￦7,000'], ['메뉴', '7,000원', '(쌀:국내산)']]) {
        assert.deepEqual(parseMealItemPrices(lines), { items: lines });
    }
});

test('an amount following an option, multiple prices or an unparsed price remains verbatim', () => {
    for (const ambiguous of [
        '우동 6,000원 / 덮밥 7,000원', '치즈 추가 500원', '선택 옵션',
        '미해석 메뉴 5.500원', '미해석 메뉴 1,00원', '메뉴 5,000원부터',
    ]) {
        const lines = ['확인된 메뉴 6,300원', ambiguous, '1,000원'];
        assert.deepEqual(parseMealItemPrices(lines), {
            items: ['확인된 메뉴', ambiguous, '1,000원'], itemPrices: ['6,300원', null, null],
        }, ambiguous);
    }
});

test('hours, quantities, origin notes, notices and standalone amounts retain every original character', () => {
    const notes = ['  (쌀:국내산)  ', '11:00~18:30', '(15:00~16:00 휴게시간)', '원산지 2종 안내', '  문의 안내  ', '가격 미정', '2개 한정판매'];
    const lines = Object.freeze(['실제 메뉴 6,500원', ...notes, '7,000원']);
    assert.deepEqual(parseMealItemPrices(lines), {
        items: ['실제 메뉴', ...notes, '7,000원'], itemPrices: ['6,500원', ...notes.map(() => null), null],
    });
    assert.deepEqual(lines, ['실제 메뉴 6,500원', ...notes, '7,000원'], 'the input is not mutated');
});

test('invalid signed, fractional, partial, spaced and out-of-range amounts are not manufactured into prices', () => {
    const lines = [
        '메뉴 -5,000원', '메뉴 +5,000원', '메뉴 5.500원', '메뉴 1,00원',
        '메뉴 6 500원', '메뉴 1,000,500원', '메뉴 0원', '메뉴 50,001원',
    ];
    assert.deepEqual(parseMealItemPrices(lines), { items: lines });
    assert.deepEqual(parseMealItemPrices([]), { items: [] });
});
