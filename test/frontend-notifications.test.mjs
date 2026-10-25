import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { noticeIdFromSearch, getPushRegistration, restorePushSubscription } from '../src/components/notice/notifications.ts';

test('notice links accept only bounded numeric notice IDs', () => {
    assert.equal(noticeIdFromSearch('?notice=26761857&language=ko'), '26761857');
    assert.equal(noticeIdFromSearch('?notice=12345678901234567890'), '12345678901234567890');
    for (const query of ['', '?other=1', '?notice=', '?notice=../1', '?notice=abc', '?notice=-1', '?notice=123456789012345678901']) {
        assert.equal(noticeIdFromSearch(query), null);
    }
});

function registeredBrowser(subscription) {
    const registration = { active: {}, pushManager: { getSubscription: async () => subscription, subscribe: () => { throw new Error('Must not silently subscribe'); } } };
    return { getRegistration: async () => registration, register: () => { throw new Error('Already registered'); } };
}

test('restoring a browser subscription re-POSTs it and requires server success', async () => {
    const data = { endpoint: 'https://push.example.test/existing', keys: { auth: 'a', p256dh: 'b' } };
    const container = registeredBrowser({ toJSON: () => data });
    const calls = [];
    assert.equal(await restorePushSubscription(container, async (url, options) => {
        calls.push(url);
        assert.equal(options.method, 'POST');
        assert.deepEqual(JSON.parse(options.body), data);
        assert.ok(options.signal instanceof AbortSignal);
        return new Response('{"success":true}', { headers: { 'content-type': 'application/json' } });
    }), true);
    assert.deepEqual(calls, ['/api/subscribe']);
    assert.equal(await restorePushSubscription(container, async () => new Response('Unavailable', { status: 503 })), false);
    assert.equal(await restorePushSubscription(container, async () => new Response('{"success":false}')), false);
});

test('startup restoration never creates a missing browser subscription', async () => {
    assert.equal(await restorePushSubscription(registeredBrowser(null), () => { throw new Error('Must not POST without an existing subscription'); }), false);
});

test('service worker registration failure and pending readiness terminate', async () => {
    let readyRead = false;
    await assert.rejects(getPushRegistration({
        getRegistration: async () => undefined,
        register: async () => { throw new Error('Registration failed'); },
        get ready() { readyRead = true; return new Promise(() => {}); },
    }, 10), /Registration failed/);
    assert.equal(readyRead, false);
    await assert.rejects(getPushRegistration({ getRegistration: async () => ({ active: null }), ready: new Promise(() => {}) }, 10), /not ready/);
});

async function worker(clientOverrides = {}) {
    const handlers = new Map(), shown = [], opened = [];
    const clients = { matchAll: async () => [], openWindow: async (url) => { opened.push(url); }, claim: async () => {}, ...clientOverrides };
    const self = {
        location: { origin: 'https://notice.example.test' },
        addEventListener: (name, handler) => handlers.set(name, handler),
        registration: { showNotification: async (title, options) => shown.push({ title, options }) },
        skipWaiting: async () => {},
    };
    vm.runInNewContext(await readFile(new URL('../public/sw.js', import.meta.url), 'utf8'), { self, clients, URL });
    async function dispatch(name, event) {
        let pending;
        handlers.get(name)({ ...event, waitUntil: (promise) => { pending = promise; } });
        await pending;
    }
    return { dispatch, shown, opened };
}

test('malformed push JSON and non-object payloads retain a safe default notice', async () => {
    const harness = await worker();
    for (const data of [{ json: () => { throw new SyntaxError('Malformed JSON'); } }, { json: () => null }, { json: () => [] }, undefined]) {
        await harness.dispatch('push', { data });
    }
    assert.equal(harness.shown.length, 4);
    for (const notice of harness.shown) {
        assert.equal(notice.title, '동국대학교 새 공지');
        assert.equal(notice.options.data.url, 'https://notice.example.test/');
    }
});

test('different notices keep distinct notification tags and external URLs are rejected', async () => {
    const harness = await worker();
    for (const noticeId of ['101', '102']) await harness.dispatch('push', { data: { json: () => ({ noticeId, url: `/?notice=${noticeId}` }) } });
    assert.deepEqual(harness.shown.map((notice) => notice.options.tag), ['dongguk-notice-101', 'dongguk-notice-102']);
    for (const url of ['https://attacker.test/', 'javascript:alert(1)', 'https://user:pass@notice.example.test/']) {
        await harness.dispatch('push', { data: { json: () => ({ url }) } });
        assert.equal(harness.shown.at(-1).options.data.url, 'https://notice.example.test/');
    }
});

test('notification clicks navigate and focus an existing same-origin client', async () => {
    const visited = [];
    const client = { url: 'https://notice.example.test/', navigate: async (url) => { visited.push(url); return { focus: async () => visited.push('focused') }; } };
    const harness = await worker({ matchAll: async () => [{ url: 'https://other.test/' }, client] });
    let closed = false;
    await harness.dispatch('notificationclick', { notification: { data: { url: '/?notice=101' }, close: () => { closed = true; } } });
    assert.equal(closed, true);
    assert.deepEqual(visited, ['https://notice.example.test/?notice=101', 'focused']);
    assert.deepEqual(harness.opened, []);
});

test('notification clicks revalidate the stored URL before opening a new client', async () => {
    const harness = await worker();
    await harness.dispatch('notificationclick', { notification: { data: { url: 'https://attacker.test/' }, close: () => {} } });
    assert.deepEqual(harness.opened, ['https://notice.example.test/']);
});
