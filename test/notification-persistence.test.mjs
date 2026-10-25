import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notificationHarness, FakeRedis, notice, subscription } from './helpers/notification-harness.mjs';

const prefix = 'dongguk-notice:push:test:v1';

function session(options = {}) {
    const harness = notificationHarness(options);
    const push = harness.PushService.getInstance();
    return { ...harness, push, run: source => harness.runNotificationCheck(push.store, push, source, options.clock) };
}

test('subscriptions survive a new server instance, refresh keys, preserve join time, and delete durably', async () => {
    const redis = new FakeRedis(); let now = 1000;
    const first = session({ redis, clock: () => now });
    const id = await first.push.addSubscription(subscription('one'));
    assert.match(id, /^[a-f0-9]{64}$/);
    now = 2000;
    const second = session({ redis, clock: () => now });
    const updated = subscription('one'); updated.keys.auth = Buffer.alloc(16, 1).toString('base64url');
    assert.equal(await second.push.addSubscription(updated), id);
    const stored = await second.push.store.get(id);
    assert.equal(stored.createdAt, 1000);
    assert.equal(stored.keys.auth, updated.keys.auth);
    assert.equal((await second.push.getSubscriptions()).length, 1);
    await second.push.removeSubscription(updated.endpoint);
    assert.equal((await first.push.getSubscriptions()).length, 0);
    assert.ok(redis.syncHeaders.some(Boolean), 'REST reads propagate Upstash sync tokens');
});

test('storage failures reject registrations and a persisted capacity limit allows only replacements', async () => {
    const app = session();
    const id = await app.push.addSubscription(subscription('existing'));
    const values = app.redis.hash(`${prefix}:subscriptions`);
    for (let i = 1; i < 1000; i++) values.set(`placeholder-${i}`, '{}');
    await app.push.addSubscription(subscription('existing'));
    assert.ok(values.has(id));
    await assert.rejects(app.push.addSubscription(subscription('extra')), app.SubscriptionCapacityError);
    app.redis.fail = command => command[0] === 'EVAL';
    await assert.rejects(app.push.addSubscription(subscription('existing')), error =>
        error instanceof app.NotificationStoreError && !error.message.includes('private'));
});

test('baseline persists without historical sends; multiple new IDs are detected beneath an unchanged first item', async () => {
    const redis = new FakeRedis(), calls = []; let now = 1000;
    const send = async (sub, payload) => calls.push([sub.endpoint.split('/').at(-1), JSON.parse(payload).noticeId]);
    const first = session({ redis, send, clock: () => now });
    await first.push.addSubscription(subscription('one'));
    assert.equal((await first.run(async () => [notice('100'), notice('90')])).state, 'baseline');
    assert.equal(calls.length, 0);
    now = 2000;
    const second = session({ redis, send, clock: () => now });
    const result = await second.run(async () => [notice('100'), notice('103'), notice('102'), notice('90')]);
    assert.equal(result.discovered, 2);
    assert.equal(result.pending, 0);
    assert.deepEqual(calls, [['one', '102'], ['one', '103']]);
    const third = session({ redis, send, clock: () => now });
    assert.equal((await third.run(async () => [notice('100'), notice('103'), notice('102')])).discovered, 0);
    assert.equal(calls.length, 2);
});

test('partial delivery records successful recipients and only retries failed ones after restart', async () => {
    const redis = new FakeRedis(), calls = []; let fail = true;
    const send = async (sub, payload) => {
        const id = sub.endpoint.split('/').at(-1); calls.push([id, JSON.parse(payload).noticeId]);
        if (id === 'retry' && fail) throw Object.assign(new Error('private'), { statusCode: 503 });
    };
    const first = session({ redis, send });
    await first.push.addSubscription(subscription('ok')); await first.push.addSubscription(subscription('retry'));
    await first.run(async () => [notice('100')]);
    const result = await first.run(async () => [notice('101'), notice('100')]);
    assert.equal(result.state, 'pending'); assert.equal(result.delivery.sent, 1); assert.equal(result.delivery.failed, 1);
    fail = false;
    const restarted = session({ redis, send });
    const retried = await restarted.run(async () => [notice('101'), notice('100')]);
    assert.equal(retried.pending, 0); assert.equal(retried.delivery.sent, 1);
    assert.deepEqual(calls, [['ok', '101'], ['retry', '101'], ['retry', '101']]);
});

test('persistent failures rotate behind later notices so healthy subscribers receive all 25 notices', async () => {
    const healthy = [], broken = [];
    const app = session({ send: async (sub, payload) => {
        const id = JSON.parse(payload).noticeId;
        if (sub.endpoint.endsWith('/broken')) {
            broken.push(id);
            throw Object.assign(new Error('temporary'), { statusCode: 503 });
        }
        healthy.push(id);
    } });
    await app.push.addSubscription(subscription('healthy'));
    await app.push.addSubscription(subscription('broken'));
    await app.run(async () => [notice('100')]);
    const notices = [notice('100'), ...Array.from({ length: 25 }, (_, index) => notice(String(125 - index)))];
    const first = await app.run(async () => notices);
    assert.equal(first.pending, 25); assert.equal(healthy.length, 20);
    const second = await app.run(async () => notices);
    assert.equal(second.pending, 25);
    assert.deepEqual(healthy, Array.from({ length: 25 }, (_, index) => String(101 + index)));
    assert.equal(new Set(healthy).size, 25, 'recorded healthy recipients are not retried');
    for (let id = 121; id <= 125; id++) assert.ok(broken.includes(String(id)), 'later notices are attempted despite earlier failures');
});

test('source failures remain explicit but do not prevent retries of a durable pending notice', async () => {
    const app = session({ send: async () => { throw new Error('temporary'); } });
    await app.push.addSubscription(subscription('one'));
    await app.run(async () => [notice('100')]);
    await app.run(async () => [notice('101'), notice('100')]);
    const resumed = session({ redis: app.redis });
    const result = await resumed.run(async () => { throw new Error('upstream offline'); });
    assert.equal(result.sourceUnavailable, true); assert.equal(result.delivery.sent, 1); assert.equal(result.pending, 0);
    const empty = session();
    assert.equal((await empty.run(async () => [])).sourceUnavailable, true);
    assert.equal(empty.redis.hash(`${prefix}:cursor`).has('initialized'), false);
});

test('new subscriptions do not receive an old pending backlog', async () => {
    let now = 1000;
    const app = session({ clock: () => now, send: async () => { throw new Error('temporary'); } });
    await app.push.addSubscription(subscription('old'));
    await app.run(async () => [notice('100')]);
    now = 2000; await app.run(async () => [notice('101'), notice('100')]);
    now = 3000; await app.push.addSubscription(subscription('new'));
    const calls = [];
    const resumed = session({ redis: app.redis, clock: () => now, send: async sub => calls.push(sub.endpoint.split('/').at(-1)) });
    await resumed.run(async () => [notice('101'), notice('100')]);
    assert.deepEqual(calls, ['old']);
});

test('an overlapping cron exits without fetching or sending and cannot release another lease', async () => {
    const app = session();
    app.redis.strings.set(`${prefix}:lock`, 'someone-else');
    const result = await app.run(async () => { throw new Error('must not fetch'); });
    assert.equal(result.state, 'busy');
    assert.equal(app.redis.strings.get(`${prefix}:lock`), 'someone-else');
});

test('lease loss during a delivery preserves pending work and never deletes the new owner lock', async () => {
    const redis = new FakeRedis();
    const app = session({ redis, send: async () => redis.strings.set(`${prefix}:lock`, 'new-owner') });
    await app.push.addSubscription(subscription('one'));
    await app.run(async () => [notice('100')]);
    await assert.rejects(app.run(async () => [notice('101'), notice('100')]), /lease lost/);
    assert.equal(await app.push.store.pendingCount(), 1);
    assert.equal(redis.strings.get(`${prefix}:lock`), 'new-owner');
});

test('bounded cron batches retain deferred work and skip already accepted recipients on retry', async () => {
    const redis = new FakeRedis(), sent = []; let now = 1000;
    const app = session({ redis, clock: () => now, send: async sub => { sent.push(sub.endpoint); now = 31000; } });
    for (let i = 0; i < 25; i++) await app.push.addSubscription(subscription(String(i)));
    await app.run(async () => [notice('100')]);
    const deferred = await app.run(async () => [notice('101'), notice('100')]);
    assert.equal(deferred.delivery.sent, 10); assert.equal(deferred.delivery.deferred, 15); assert.equal(deferred.pending, 1);
    const next = session({ redis, clock: () => now, send: async sub => sent.push(sub.endpoint) });
    const completed = await next.run(async () => [notice('101'), notice('100')]);
    assert.equal(completed.delivery.sent, 15); assert.equal(completed.pending, 0);
    assert.equal(new Set(sent).size, 25); assert.equal(sent.length, 25);
});

test('subscribe API waits for persistence and reports unavailable rather than false success', async () => {
    const app = notificationHarness();
    const route = app.load('src/app/api/subscribe/route.ts');
    const request = () => new Request('https://fixture.test/api/subscribe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(subscription('one')) });
    app.redis.fail = () => true;
    const failed = await route.POST(request()); assert.equal(failed.status, 503);
    app.redis.fail = null;
    const saved = await route.POST(request()); assert.equal(saved.status, 200);
    assert.match((await saved.json()).subscriptionId, /^[a-f0-9]{64}$/);
    const restarted = notificationHarness({ redis: app.redis });
    assert.equal((await restarted.PushService.getInstance().getSubscriptions()).length, 1);
});

test('environment namespaces keep preview subscriptions out of production', async () => {
    const redis = new FakeRedis();
    const preview = session({ redis, env: { VERCEL_ENV: 'preview' } });
    await preview.push.addSubscription(subscription('preview'));
    const production = session({ redis, env: { VERCEL_ENV: 'production' } });
    assert.equal((await production.push.getSubscriptions()).length, 0);
});

test('notify HTTP contract distinguishes unauthorized, upstream failure, baseline, pending retry, and busy', async () => {
    let notices = [], fail = false;
    const app = notificationHarness({
        env: { CRON_SECRET: 'fixture-cron-secret-0123456789' },
        source: async count => { assert.equal(count, 120); return notices; },
        send: async () => { if (fail) throw new Error('temporary provider failure'); },
    });
    const route = app.load('src/app/api/notify/route.ts');
    const request = authorized => new Request('https://fixture.test/api/notify', {
        headers: authorized ? { authorization: 'Bearer fixture-cron-secret-0123456789' } : {},
    });
    const unauthorized = await route.GET(request(false));
    assert.equal(unauthorized.status, 401); assert.equal(app.redis.calls.length, 0);
    const upstream = await route.GET(request(true));
    assert.equal(upstream.status, 502); assert.equal((await upstream.json()).sourceUnavailable, true);
    await app.PushService.getInstance().addSubscription(subscription('one'));
    notices = [notice('100')];
    const baseline = await route.GET(request(true));
    assert.equal(baseline.status, 200); assert.equal((await baseline.json()).state, 'baseline');
    notices = [notice('101'), notice('100')]; fail = true;
    const pending = await route.GET(request(true));
    assert.equal(pending.status, 503); assert.equal(pending.headers.get('retry-after'), '1800');
    assert.equal((await pending.json()).pending, 1);
    fail = false;
    const complete = await route.GET(request(true));
    assert.equal(complete.status, 200); assert.equal((await complete.json()).pending, 0);
    app.redis.strings.set(`${prefix}:lock`, 'other-instance');
    const busy = await route.GET(request(true));
    assert.equal(busy.status, 202);
    for (const response of [unauthorized, upstream, baseline, pending, complete, busy]) {
        assert.equal(response.headers.get('cache-control'), 'no-store');
    }
});
