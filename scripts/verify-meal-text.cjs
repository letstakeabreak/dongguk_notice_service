// Frozen acceptance checks for the official 2026-10-26..30 menus.
const { spawnSync } = require('node:child_process');
const { readFileSync, writeFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const base = process.argv[2];
const mode = process.argv[3];
assert.ok(['local', 'staged', 'production'].includes(mode));
assert.ok(base && /^https?:\/\//.test(base));
const directory = 'docs/renewal/evidence/meal-text-20261027';
const observations = [];
process.umask(0o077);
function get(label, path, expected = 200) {
    const bodyPath = `/tmp/dongguk-meal-text-${mode}-${label}.body`;
    const started = Date.now();
    const flags = ['--silent', '--show-error', '--max-time', '80', '--output', bodyPath, '--write-out', '%{http_code}'];
    const run = mode === 'staged'
        ? spawnSync('npx', ['--yes', 'vercel@65.2.0', 'curl', path, '--deployment', base, '--', ...flags], { encoding: 'utf8', timeout: 100000 })
        : spawnSync('curl', [base + path, ...flags], { encoding: 'utf8', timeout: 100000 });
    assert.equal(run.status, 0, `${label}: completed`);
    assert.equal(Number(run.stdout.trim()), expected, `${label}: HTTP ${expected}`);
    const bytes = readFileSync(bodyPath);
    const body = label === 'home' ? bytes.toString() : JSON.parse(bytes.toString());
    observations.push({ label, path, status: expected, ms: Date.now() - started, ...(body.success ? {
        collection: body.collection, sourceWeek: body.sourceWeek,
        text: body.restaurants?.[0]?.weeklyMenu?.text,
        meals: body.restaurants?.[0]?.meals,
    } : {}) });
    return body;
}
assert.match(get('home', '/?view=meals'), /notice-app/);
const mains = ['(뚝)순살감자탕', '제육볶음비빔밥', '(뚝)매콤치즈불닭', '뚝)우삼겹순두부찌개', '(뚝)주꾸미샤브샤브'];
let checkedAt;
for (let index = 0; index < 5; index++) {
    const date = `2026-10-${26 + index}`;
    const body = get(`dflex-${date}`, `/api/meals?source=dflex&date=${date}`);
    assert.equal(body.success, true);
    assert.equal(body.isInSourceWeek, true);
    assert.equal(body.date, date);
    assert.equal(body.collection.stale, false);
    checkedAt ??= body.collection.checkedAt;
    assert.equal(body.collection.checkedAt, checkedAt, 'date queries share a persisted weekly snapshot');
    const restaurant = body.restaurants[0];
    assert.equal(restaurant.weeklyMenu.text.status, 'ready');
    assert.equal(restaurant.weeklyMenu.text.method, 'pdf-text');
    assert.equal(restaurant.weeklyMenu.text.fingerprint, 'bb5881d1c2a5b1d284591e59196df3153386e785bd1f8449f5292ef4f23e5b65');
    assert.equal(restaurant.meals.length, 3);
    assert.equal(restaurant.meals[0].items[0], mains[index]);
    assert.deepEqual(restaurant.meals.map(meal => meal.price), ['6,500원', '7,500원', '6,500원']);
    assert.deepEqual(restaurant.meals[0].hours, ['11:30~14:00']);
}
const namsan = get('namsan-pending', '/api/meals?source=namsan&date=2026-10-27');
assert.equal(namsan.success, true);
assert.equal(namsan.restaurants[0].weeklyMenu.text.status, 'pending');
assert.equal(namsan.restaurants[0].weeklyMenu.text.reason, 'ocr-not-configured');
assert.equal(namsan.restaurants[0].meals.length, 0);
assert.equal(namsan.restaurants[0].weeklyMenu.images.length, 1);
const previous = get('dflex-previous', '/api/meals?source=dflex&date=2026-10-20');
assert.equal(previous.restaurants[0].weeklyMenu.text.status, 'ready');
assert.equal(previous.restaurants[0].weeklyMenu.text.fingerprint, '818b966f60a3bab0f3fc11b2789c1bd552931f83d0c256e5409b47dc8fd44f3d');
assert.equal(previous.restaurants[0].meals[0].items[0], '(뚝)순살돼지갈비찜');
for (const source of ['dflex', 'namsan']) {
    const outside = get(`${source}-outside`, `/api/meals?source=${source}&date=2026-10-31`);
    assert.equal(outside.isInSourceWeek, false);
    assert.equal(outside.restaurants[0].status, 'unavailable');
    assert.deepEqual(outside.restaurants[0].meals, []);
}
get('refresh-unauthorized', '/api/meals/refresh', 401);
get('invalid-date', '/api/meals?source=dflex&date=2026-02-30', 400);
get('ambiguous-source', '/api/meals?source=dflex&source=namsan', 400);
const result = { at: new Date().toISOString(), base, mode, checks: observations.length, result: 'passed', observations };
writeFileSync(`${directory}/${mode}-http.json`, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ mode, checks: observations.length, result: 'passed' }));
