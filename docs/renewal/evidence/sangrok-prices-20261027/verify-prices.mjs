// Frozen acceptance comparison against the observed official 2026-10-27 menu.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const [file, mode] = process.argv.slice(2);
assert.ok(file && ['local', 'staged', 'production'].includes(mode));
const payload = JSON.parse(readFileSync(file, 'utf8'));
const expected = JSON.parse(readFileSync(new URL('./source-after.json', import.meta.url), 'utf8'));
const before = JSON.parse(readFileSync(new URL('./before.json', import.meta.url), 'utf8'));
assert.equal(payload.success, true);
assert.equal(payload.date, '2026-10-27');
assert.deepEqual(payload.restaurants, expected.restaurants, 'all observed dishes, prices, hours and origin notes match');
assert.deepEqual(payload.restaurants[0], before.restaurants[0], 'third-floor shared-price data stays unchanged');
const rows = payload.restaurants.filter(restaurant => restaurant.id !== 'sangrok-3f').map(restaurant => ({
    restaurant: restaurant.id,
    sharedPrices: restaurant.meals.map(meal => meal.price).filter(Boolean),
    items: restaurant.meals.flatMap(meal => meal.items.flatMap((name, index) => meal.itemPrices?.[index] ? [{ name, price: meal.itemPrices[index] }] : [])),
}));
assert.equal(rows.find(row => row.restaurant === 'sangrok-1f').items.length, 17);
assert.equal(rows.find(row => row.restaurant === 'sangrok-2f').items.length, 4);
const result = { checkedAt: new Date().toISOString(), mode, result: 'passed', sourceUrl: payload.sourceUrl, date: payload.date, rows };
writeFileSync(new URL(`./${mode}-checks.json`, import.meta.url), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ mode, result: result.result, firstFloorPrices: 17, secondFloorPrices: 4, sharedPricesAndNotesPreserved: true }));
