import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { validPushSubscription } from '../src/lib/RequestSecurity.ts';

function service(sendNotification, configured = true, overrides = {}) {
    const source = readFileSync(new URL('../src/lib/PushService.ts', import.meta.url), 'utf8');
    const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    const module = { exports: {} };
    vm.runInNewContext(code, {
        module, exports: module.exports,
        require(name) {
            if (name === 'web-push') return { setVapidDetails: overrides.configure ?? (() => {}), sendNotification };
            if (name === './RequestSecurity') return { validPushSubscription };
            throw new Error(`Unexpected module ${name}`);
        },
        process: { env: configured ? { NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'test', VAPID_PRIVATE_KEY: 'test' } : {} },
        Date: overrides.clock ?? Date,
    });
    return module.exports;
}

const subscription = (id) => ({
    endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
    keys: { p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64)]).toString('base64url'), auth: Buffer.alloc(16).toString('base64url') },
});
const payload = { title: 'Test notice', body: 'Fixture only', noticeId: '123', url: '/?notice=123' };

test('push configuration fails explicitly before accepting a subscription', () => {
    const { PushService, PushConfigurationError } = service(async () => {}, false);
    assert.throws(() => PushService.getInstance(), PushConfigurationError);
});

test('invalid VAPID keys are also classified as configuration errors', () => {
    const { PushService, PushConfigurationError } = service(async () => {}, true, { configure() { throw new Error('Invalid key'); } });
    assert.throws(() => PushService.getInstance(), PushConfigurationError);
});

test('subscription re-registration replaces encryption keys without duplication', () => {
    const { PushService } = service(async () => {});
    const push = PushService.getInstance();
    push.addSubscription(subscription('same'));
    const updated = subscription('same');
    updated.keys.auth = Buffer.alloc(16, 1).toString('base64url');
    push.addSubscription(updated);
    assert.equal(push.getSubscriptions().length, 1);
    assert.equal(push.getSubscriptions()[0].keys.auth, updated.keys.auth);
});

test('temporary push failures are reported and retained; only 404/410 expire subscriptions', async () => {
    const attempted = [];
    const { PushService } = service(async (sub, body, options) => {
        attempted.push(sub.endpoint);
        assert.equal(JSON.parse(body).noticeId, '123');
        assert.equal(options.timeout, 10000);
        const id = sub.endpoint.split('/').at(-1);
        if (id !== 'ok') throw Object.assign(new Error('provider details must not escape'), { statusCode: Number(id) });
    });
    const push = PushService.getInstance();
    for (const id of ['ok', '404', '410', '429', '503']) push.addSubscription(subscription(id));
    const result = await push.sendToAll(payload);
    assert.equal(result.sent, 1);
    assert.equal(result.expired, 2);
    assert.equal(result.failed, 2);
    assert.equal(attempted.length, 5);
    assert.deepEqual(Array.from(push.getSubscriptions(), (sub) => sub.endpoint.split('/').at(-1)), ['ok', '429', '503']);
    attempted.length = 0;
    assert.equal((await push.sendToAll(payload)).failed, 2);
    assert.equal(attempted.length, 3, 'temporary failures remain eligible for retry');
});

test('provider requests are limited to ten concurrent deliveries', async () => {
    let active = 0;
    let maximum = 0;
    const { PushService } = service(async () => {
        active++;
        maximum = Math.max(maximum, active);
        await new Promise((resolve) => setTimeout(resolve, 2));
        active--;
    });
    const push = PushService.getInstance();
    for (let i = 0; i < 25; i++) push.addSubscription(subscription(String(i)));
    assert.equal((await push.sendToAll(payload)).sent, 25);
    assert.equal(maximum, 10);
});

test('slow providers defer remaining subscriptions within the cron time budget', async () => {
    let elapsed = 0;
    const { PushService } = service(async () => { elapsed = 30_000; }, true, { clock: { now: () => elapsed } });
    const push = PushService.getInstance();
    for (let i = 0; i < 25; i++) push.addSubscription(subscription(String(i)));
    const result = await push.sendToAll(payload);
    assert.equal(result.sent, 10);
    assert.equal(result.failed, 0);
    assert.equal(result.deferred, 15);
    assert.equal(push.getSubscriptions().length, 25);
});
