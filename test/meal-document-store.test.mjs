import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import { seoulDate, validMealDate } from '../src/lib/MealScraper.ts';
import { validCronAuthorization } from '../src/lib/RequestSecurity.ts';

const require = createRequire(import.meta.url);
const DAY = 86_400_000;
const clone = value => JSON.parse(JSON.stringify(value));
function document(provider = 'dflex', start = '2026-10-26', end = '2026-10-30', suffix = '1') {
    const origin = provider === 'namsan' ? 'https://dorm.dongguk.edu' : 'https://www.dongguk.edu';
    const board = provider === 'namsan' ? 'food' : 'FOODDFLEX';
    return { title: '주간 식단표', publishedDate: start, week: { start, end }, sourceUrl: `${origin}/article/${board}/detail/${suffix}`,
        images: [{ url: `${origin}/cmmn/fileView?path=/ckeditor//${board}&physical=${suffix}.png&contentType=image`, alt: '주간 식단표' }], attachments: [] };
}

// Persistence/lease protocol double. The real provider is verified separately.
class MealRedis {
    values = new Map(); calls = []; fail = false;
    constructor(now) { this.now = now; }
    get(key) { const item = this.values.get(key); if (!item || item.expires <= this.now()) { this.values.delete(key); return null; } return item.value; }
    set(key, value, seconds) { this.values.set(key, { value, expires: this.now() + Number(seconds) * 1000 }); }
    fetch = async (url, options) => {
        assert.equal(url, 'https://fixture.upstash.io/');
        assert.equal(options.redirect, 'error');
        assert.equal(options.cache, 'no-store');
        const command = JSON.parse(options.body); this.calls.push(command);
        if (this.fail) throw new Error('fixture-private-value must not escape');
        const [name, ...args] = command;
        let result;
        if (name === 'MGET') result = args.map(key => this.get(key));
        else if (name === 'SET') {
            const [key, value, mode, expiryMode, seconds] = args;
            assert.equal(mode, 'NX'); assert.equal(expiryMode, 'EX'); assert.equal(seconds, 120);
            if (this.get(key)) result = null;
            else { this.set(key, value, seconds); result = 'OK'; }
        } else if (name === 'EVAL') {
            const [script, keyCount, ...rest] = args, keys = rest.slice(0, keyCount), values = rest.slice(keyCount);
            if (script.startsWith('-- meal-ocr-budget')) {
                const count = Number(this.get(keys[0]) || 0);
                if (count >= Number(values[0])) result = 0;
                else { this.set(keys[0], String(count + 1), values[1]); result = 1; }
            } else if (this.get(keys[0]) !== values[0]) result = 0;
            else if (script.startsWith('-- meal-document-save')) {
                const previous = this.get(keys[1]);
                if (!previous || JSON.parse(previous).document.week.start <= values[3]) this.set(keys[1], values[1], values[4]);
                this.set(keys[2], values[1], values[4]); this.set(keys[3], values[2], values[4]); result = 1;
            } else if (script.startsWith('-- meal-document-attempt')) { this.set(keys[1], values[1], values[2]); result = 1; }
            else if (script.startsWith('-- meal-document-release')) { this.values.delete(keys[0]); result = 1; }
            else throw new Error('Unsupported test script');
        } else throw new Error('Unsupported test command');
        return Response.json({ result }, { headers: { 'upstash-sync-token': String(this.calls.length) } });
    };
}

function harness({ now = () => Date.parse('2026-10-27T00:00:00Z'), redis = new MealRedis(now), env = {}, loader = async provider => document(provider) } = {}) {
    const environment = { KV_REST_API_URL: 'https://fixture.upstash.io/', KV_REST_API_TOKEN: 'fixture-only', VERCEL_ENV: 'test', CRON_SECRET: 'fixture-cron-secret-0123456789', ...env };
    const modules = new Map();
    const load = relative => {
        if (modules.has(relative)) return modules.get(relative).exports;
        const compiled = { exports: {} }; modules.set(relative, compiled);
        const source = readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
        const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
        vm.runInNewContext(js, { module: compiled, exports: compiled.exports, Buffer, URL, AbortSignal, Response, Date, process: { env: environment }, fetch: redis.fetch,
            require(name) {
                if (name === '@/lib/MealDocumentStore') return load('src/lib/MealDocumentStore.ts');
                if (name === '@/lib/WeeklyMealText') return { fetchWeeklyMealWithText: loader };
                if (name === '@/lib/MealScraper') return { seoulDate, validMealDate };
                if (name === '@/lib/RequestSecurity') return { validCronAuthorization };
                if (name === 'next/server') return { NextResponse: { json: (value, options) => Response.json(value, options) } };
                return require(name);
            } }, { filename: relative });
        return compiled.exports;
    };
    const storeModule = load('src/lib/MealDocumentStore.ts');
    return { ...storeModule, store: new storeModule.MealDocumentStore(redis.fetch, now), redis, load };
}

test('one persistent weekly snapshot serves different dates and survives a new server instance', async () => {
    let now = Date.parse('2026-10-27T00:00:00Z'), calls = 0;
    const clock = () => now, redis = new MealRedis(clock);
    const first = harness({ now: clock, redis });
    const saved = await first.store.getOrRefresh('dflex', '2026-10-27', async previous => { assert.equal(previous, undefined); calls++; return document(); });
    assert.equal(saved.state, 'refreshed'); assert.equal(saved.storage, 'redis'); assert.equal(saved.stale, false);
    now += 1000;
    const second = harness({ now: clock, redis });
    const cached = await second.store.getOrRefresh('dflex', '2026-10-30', async () => { throw new Error('must not refetch'); });
    assert.equal(cached.state, 'fresh'); assert.equal(cached.fingerprint, saved.fingerprint); assert.equal(calls, 1);
    assert.equal(redis.get('dongguk-notice:meals:test:v1:dflex:week:2026-10-26') !== null, true);
    assert.equal([...redis.values.keys()].some(key => key.includes(':push:')), false);
});

test('force refresh reuses previous document, detects revisions, and distinguishes fetch from successful check time', async () => {
    let now = Date.parse('2026-10-27T00:00:00Z'); const app = harness({ now: () => now });
    const first = await app.store.getOrRefresh('dflex', '2026-10-27', async () => document());
    now += 1000;
    const checked = await app.store.getOrRefresh('dflex', '2026-10-27', async previous => { assert.deepEqual(clone(previous), document()); return previous; }, { force: true });
    assert.equal(checked.fetchedAt, first.fetchedAt); assert.notEqual(checked.lastCheckedAt, first.lastCheckedAt);
    now += 1000;
    const revised = await app.store.getOrRefresh('dflex', '2026-10-27', async previous => ({ ...previous, title: '수정 주간 식단표' }), { force: true });
    assert.notEqual(revised.fingerprint, first.fingerprint); assert.notEqual(revised.fetchedAt, first.fetchedAt);
});

test('historical week collection does not replace the latest document or bleed another week into a matching lookup', async () => {
    const app = harness();
    await app.store.getOrRefresh('dflex', '2026-10-27', async () => document());
    const older = await app.store.getOrRefresh('dflex', '2026-10-20', async () => document('dflex', '2026-10-19', '2026-10-23', '2'));
    assert.equal(older.document.week.start, '2026-10-19');
    const latestRaw = JSON.parse(app.redis.get('dongguk-notice:meals:test:v1:dflex:latest'));
    assert.equal(latestRaw.document.week.start, '2026-10-26');
    const oldCached = await app.store.getOrRefresh('dflex', '2026-10-22', async () => { throw new Error('must use matching saved week'); });
    assert.equal(oldCached.document.week.start, '2026-10-19');
});

test('failed collection preserves last good data, reports stale, backs off, and later recovers', async () => {
    let now = Date.parse('2026-10-27T00:00:00Z'); const app = harness({ now: () => now });
    const saved = await app.store.getOrRefresh('dflex', '2026-10-27', async () => document());
    now += 3_600_000;
    const failed = await app.store.getOrRefresh('dflex', '2026-10-27', async () => { throw new Error('private upstream details'); });
    assert.equal(failed.state, 'stale'); assert.equal(failed.stale, true); assert.equal(failed.refreshError, true);
    assert.equal(failed.fetchedAt, saved.fetchedAt); assert.equal(failed.lastCheckedAt, saved.lastCheckedAt);
    assert.equal(JSON.stringify(failed).includes('private upstream'), false);
    const retained = await app.store.getOrRefresh('dflex', '2026-10-27', async () => { throw new Error('backoff must skip source'); });
    assert.equal(retained.stale, true);
    now += 60_001;
    const recovered = await app.store.getOrRefresh('dflex', '2026-10-27', async () => document());
    assert.equal(recovered.stale, false); assert.equal(recovered.refreshError, false);
    now += 7 * DAY + 1;
    await assert.rejects(app.store.getOrRefresh('dflex', '2026-10-27', async () => { throw new Error(); }), /Meal source unavailable/);
});

test('cold failures persist retry backoff and force allows a recovery check', async () => {
    const app = harness(); let calls = 0;
    const failing = async () => { calls++; throw new Error(); };
    await assert.rejects(app.store.getOrRefresh('namsan', '2026-10-27', failing), /unavailable/);
    await assert.rejects(app.store.getOrRefresh('namsan', '2026-10-27', failing), /unavailable/);
    assert.equal(calls, 1);
    assert.equal((await app.store.getOrRefresh('namsan', '2026-10-27', async () => document('namsan'), { force: true })).stale, false);
});

test('a provider lease prevents duplicate source work and never releases a replacement owner lease', async () => {
    let now = Date.parse('2026-10-27T00:00:00Z'); const app = harness({ now: () => now });
    await app.store.getOrRefresh('dflex', '2026-10-27', async () => document()); now += 3_600_000;
    let finish; const gate = new Promise(resolve => { finish = resolve; });
    let started; const startedGate = new Promise(resolve => { started = resolve; });
    const running = app.store.getOrRefresh('dflex', '2026-10-27', async () => { started(); await gate; return document(); });
    await startedGate;
    const overlap = await app.store.getOrRefresh('dflex', '2026-10-27', async () => { throw new Error('must not run'); });
    assert.equal(overlap.state, 'busy'); assert.equal(overlap.stale, true);
    const key = 'dongguk-notice:meals:test:v1:dflex:lock'; app.redis.set(key, 'new-owner', 120);
    finish();
    await assert.rejects(running, /lease lost/); assert.equal(app.redis.get(key), 'new-owner');
    app.redis.set('dongguk-notice:meals:test:v1:namsan:lock', 'other', 120);
    await assert.rejects(app.store.getOrRefresh('namsan', '2026-10-27', async () => document('namsan')), app.MealDocumentBusyError);
});

test('invalid and oversized documents cannot overwrite an existing verified snapshot', async () => {
    const app = harness(); const saved = await app.store.getOrRefresh('dflex', '2026-10-27', async () => document());
    for (const bad of [document('namsan'), { ...document(), week: { start: '2026-02-30', end: '2026-03-01' } }, { ...document(), excess: 'x'.repeat(65_536) }]) {
        const rejected = await app.store.getOrRefresh('dflex', '2026-10-27', async () => bad, { force: true });
        assert.equal(rejected.stale, true); assert.equal(rejected.fingerprint, saved.fingerprint);
    }
    await assert.rejects(app.store.getOrRefresh('other', '2026-10-27', async () => document()), /Invalid meal cache request/);
    await assert.rejects(app.store.getOrRefresh('dflex', '2026-02-30', async () => document()), /Invalid meal cache request/);
});

test('storage errors are sanitized and development fallback is explicit and resettable', async () => {
    const app = harness(); app.redis.fail = true;
    await assert.rejects(app.store.getOrRefresh('dflex', '2026-10-27', async () => document()), error => /Meal storage unavailable/.test(error.message) && !error.message.includes('private'));
    const memory = harness({ env: { KV_REST_API_URL: undefined, KV_REST_API_TOKEN: undefined, VERCEL_ENV: 'development', NODE_ENV: 'development' } });
    const saved = await memory.store.getOrRefresh('dflex', '2026-10-27', async () => document()); assert.equal(saved.storage, 'memory');
    memory.MealDocumentStore.resetMemoryForTests();
    await assert.rejects(memory.store.getOrRefresh('dflex', '2026-10-27', async () => { throw new Error(); }), /Meal source unavailable/);
    assert.throws(() => harness({ env: { KV_REST_API_URL: undefined, KV_REST_API_TOKEN: undefined, NODE_ENV: 'production' } }), /not configured/);
});

test('preview and production use separate meal namespaces', async () => {
    const redis = new MealRedis(() => Date.parse('2026-10-27T00:00:00Z'));
    const preview = harness({ redis, env: { VERCEL_ENV: 'preview' } });
    await preview.store.getOrRefresh('dflex', '2026-10-27', async () => document());
    const production = harness({ redis, env: { VERCEL_ENV: 'production' } }); let fetched = false;
    await production.store.getOrRefresh('dflex', '2026-10-27', async () => { fetched = true; return document(); });
    assert.equal(fetched, true);
});

test('the monthly OCR budget accepts twenty requests and rejects the next request across server instances and environments', async () => {
    const clock = () => Date.parse('2026-10-27T00:00:00Z'), redis = new MealRedis(clock);
    const preview = harness({ now: clock, redis, env: { VERCEL_ENV: 'preview' } });
    const production = harness({ now: clock, redis, env: { VERCEL_ENV: 'production' } });
    const accepted = await Promise.all(Array.from({ length: 20 }, (_, index) => (index % 2 ? preview : production).store.reserveOcrRequest()));
    assert.equal(accepted.every(Boolean), true);
    assert.equal(await harness({ now: clock, redis }).store.reserveOcrRequest(), false);
    assert.equal(redis.get('dongguk-notice:meals:ocr:v1:2026-10'), '20');
    assert.equal([...redis.values.keys()].filter(key => key.includes(':ocr:')).length, 1);
    redis.fail = true;
    await assert.rejects(production.store.reserveOcrRequest(), /Meal storage unavailable/);
});

test('OCR usage starts a new UTC monthly key without resetting the previous month count', async () => {
    let now = Date.parse('2026-10-31T23:59:59Z'); const app = harness({ now: () => now });
    for (let index = 0; index < 20; index++) assert.equal(await app.store.reserveOcrRequest(), true);
    assert.equal(await app.store.reserveOcrRequest(), false);
    now += 1000;
    assert.equal(await app.store.reserveOcrRequest(), true);
    assert.equal(app.redis.get('dongguk-notice:meals:ocr:v1:2026-10'), '20');
    assert.equal(app.redis.get('dongguk-notice:meals:ocr:v1:2026-11'), '1');
});

function extractedDocument() {
    const source = document();
    return { ...source, text: { status: 'ready', method: 'pdf-text', fingerprint: 'a'.repeat(64) },
        days: Array.from({ length: 5 }, (_, index) => ({ date: `2026-10-${26 + index}`, meals: [
            { period: '중식', corner: 'A코너', status: 'available', items: ['쌀밥', '배추김치'], price: '6,500원', hours: ['11:30~14:00'] },
        ] })) };
}

test('structured cached meals require exact complete source dates and valid extraction metadata', async () => {
    const app = harness();
    const good = extractedDocument();
    await app.store.getOrRefresh('dflex', '2026-10-27', async () => good);
    const cases = [
        value => { value.days.pop(); },
        value => { value.days[1].date = value.days[0].date; },
        value => { value.days[1].date = '2026-11-03'; },
        value => { value.days.reverse(); },
        value => { value.text.status = 'unknown'; },
        value => { value.text.method = 'google-vision'; },
        value => { value.text.method = 'none'; },
        value => { value.text.fingerprint = 'broken'; },
        value => { value.text.status = 'pending'; },
        value => { delete value.text; },
    ];
    for (const mutate of cases) {
        const bad = clone(good); mutate(bad);
        const result = await app.store.getOrRefresh('dflex', '2026-10-27', async () => bad, { force: true });
        assert.equal(result.refreshError, true); assert.deepEqual(clone(result.document), good);
    }
});

test('invalid meal fields, statuses, prices and excessive text cannot overwrite a verified text menu', async () => {
    const app = harness(); const good = extractedDocument();
    await app.store.getOrRefresh('dflex', '2026-10-27', async () => good);
    for (const mutate of [
        meal => { meal.items = []; },
        meal => { meal.status = 'closed'; },
        meal => { meal.status = 'unavailable'; },
        meal => { meal.items = ['휴무', '쌀밥']; },
        meal => { meal.price = '-100원'; },
        meal => { meal.price = '100,000원'; },
        meal => { meal.items = ['x'.repeat(151)]; },
        meal => { meal.items = ['문자\u0000']; },
        meal => { meal.hours = ['x'.repeat(101)]; },
        meal => { meal.period = ''; },
        meal => { meal.status = 'unknown'; },
    ]) {
        const bad = clone(good); mutate(bad.days[0].meals[0]);
        assert.equal((await app.store.getOrRefresh('dflex', '2026-10-27', async () => bad, { force: true })).refreshError, true);
    }
    const closed = clone(good); closed.days[0].meals[0] = { ...closed.days[0].meals[0], status: 'closed', items: ['휴무'], price: null };
    assert.equal((await app.store.getOrRefresh('dflex', '2026-10-27', async () => closed, { force: true })).refreshError, false);
});

test('future references use the latest saved period without refetching on every request', async () => {
    const app = harness(); let calls = 0;
    await app.store.getOrRefresh('dflex', '2026-10-27', async () => { calls++; return document(); });
    for (const date of ['2026-10-31', '2026-11-02', '2026-11-04']) {
        const result = await app.store.getOrRefresh('dflex', date, async () => { calls++; throw new Error('fresh reference should not refetch'); });
        assert.equal(result.document.week.start, '2026-10-26'); assert.equal(result.document.week.end, '2026-10-30');
    }
    assert.equal(calls, 1);
});

test('a repeated historical date outside the board window reuses its freshly checked latest reference', async () => {
    let now = Date.parse('2026-10-27T00:00:00Z'); const app = harness({ now: () => now }); let calls = 0;
    const latestOnly = async () => { calls++; return document(); };
    await app.store.getOrRefresh('dflex', '2026-10-27', latestOnly);
    const reference = await app.store.getOrRefresh('dflex', '2026-09-01', latestOnly);
    assert.equal(reference.document.week.start, '2026-10-26');
    assert.equal(calls, 2, 'an uncached historical date is checked once against the board');
    assert.equal(JSON.parse(app.redis.get('dongguk-notice:meals:test:v1:dflex:attempt')).requestedDate, '2026-09-01');
    await app.store.getOrRefresh('dflex', '2026-09-01', latestOnly);
    assert.equal(calls, 2);
    now += 3_600_000;
    await app.store.getOrRefresh('dflex', '2026-09-01', latestOnly);
    assert.equal(calls, 3, 'the reference is rechecked after the normal freshness interval');
});

test('refresh HTTP requires cron authentication, validates query before work, refreshes both providers and reports partial failure', async () => {
    let calls = 0, fail = false;
    const app = harness({ loader: async provider => { calls++; if (fail && provider === 'dflex') throw new Error('private'); return document(provider); } });
    const route = app.load('src/app/api/meals/refresh/route.ts');
    const request = (query = '', authorized = true) => new Request('https://fixture.test/api/meals/refresh' + query, { headers: authorized ? { authorization: 'Bearer fixture-cron-secret-0123456789' } : {} });
    assert.equal((await route.GET(request('', false))).status, 401);
    for (const query of ['?source=sangrok', '?source=dflex&source=namsan', '?date=2026-02-30', '?unexpected=1', '?date=2026-10-27&date=2026-10-28']) assert.equal((await route.GET(request(query))).status, 400);
    assert.equal(calls, 0);
    const first = await route.GET(request('?date=2026-10-27')); assert.equal(first.status, 200);
    const data = await first.json(); assert.equal(data.results.length, 2); assert.equal(data.results.every(value => value.storage === 'redis' && value.state === 'refreshed'), true);
    assert.equal(first.headers.get('cache-control'), 'no-store');
    fail = true;
    const partial = await route.GET(request('?date=2026-10-27')); assert.equal(partial.status, 503);
    const body = await partial.json(); assert.equal(body.results.find(value => value.provider === 'dflex').stale, true);
    assert.equal(JSON.stringify(body).includes('private'), false);
    assert.equal(calls, 4, 'the scheduled route force-checks even a fresh saved week');
});
