import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';

test('built API routes reject unauthorized, SSRF and oversized requests before side effects', async (t) => {
    const probe = createServer();
    await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
    const { port } = probe.address();
    await new Promise(resolve => probe.close(resolve));
    const app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(port)], {
        cwd: new URL('..', import.meta.url),
        env: { ...process.env, CRON_SECRET: 'local-test-secret-0123456789', NEXT_PUBLIC_VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: '', NEXT_TELEMETRY_DISABLED: '1' },
        stdio: 'ignore',
    });
    const base = `http://127.0.0.1:${port}`;
    try {
        let ready = false;
        for (let attempt = 0; attempt < 100; attempt++) {
            try {
                const response = await fetch(`${base}/api/notify`);
                if (response.status === 401) { ready = true; break; }
            } catch { /* wait for startup */ }
            if (app.exitCode !== null) throw new Error(`Next.js exited ${app.exitCode}`);
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        assert.ok(ready, 'production server started');
        await t.test('cron rejects absent and incorrect credentials', async () => {
            for (const headers of [{}, { authorization: 'Bearer invalid' }]) {
                assert.equal((await fetch(`${base}/api/notify`, { headers })).status, 401);
            }
        });
        await t.test('attachment proxy rejects hostname, userinfo and path bypasses', async () => {
            for (const url of [
                'https://www.dongguk.edu.attacker.test/cmmn/fileDown.do',
                'https://www.dongguk.edu@127.0.0.1/cmmn/fileDown.do',
                'https://www.dongguk.edu/other?url=fileDown.do',
            ]) {
                assert.equal((await fetch(`${base}/api/attachment?url=${encodeURIComponent(url)}`)).status, 400);
            }
        });
        await t.test('subscription API rejects private endpoints and large request bodies', async () => {
            for (const body of [JSON.stringify({ endpoint: 'http://127.0.0.1/private' }), JSON.stringify({ value: 'x'.repeat(9000) })]) {
                assert.equal((await fetch(`${base}/api/subscribe`, {
                    method: 'POST', headers: { 'content-type': 'application/json' }, body,
                })).status, 400);
            }
            assert.equal((await fetch(`${base}/api/subscribe`, {
                method: 'DELETE', headers: { 'content-type': 'application/json' }, body: '{"endpoint":"https://attacker.test/"}',
            })).status, 400);
        });
        await t.test('notice detail API rejects non-numeric identifiers', async () => {
            const response = await fetch(`${base}/api/scrape/not-a-notice-id`);
            assert.equal(response.status, 400);
            assert.equal(response.headers.get('cache-control'), 'no-store');
        });
        await t.test('meal source and image routes reject unsupported or ambiguous inputs', async () => {
            for (const path of [
                '/api/meals?source=unknown',
                '/api/meals?source=namsan&source=dflex',
                '/api/meals?source=dflex&date=2026-02-30',
                '/api/meals/image?' + new URLSearchParams({ source: 'namsan', url: 'https://127.0.0.1/cmmn/fileView' }),
            ]) {
                const response = await fetch(base + path);
                assert.equal(response.status, 400);
                assert.equal(response.headers.get('cache-control'), 'no-store');
            }
        });
        await t.test('meal refresh rejects missing authorization and malformed queries before collection', async () => {
            for (const headers of [{}, { authorization: 'Bearer invalid' }]) {
                const response = await fetch(`${base}/api/meals/refresh`, { headers });
                assert.equal(response.status, 401);
                assert.equal(response.headers.get('cache-control'), 'no-store');
            }
            const headers = { authorization: 'Bearer local-test-secret-0123456789' };
            for (const query of ['source=sangrok', 'source=namsan&source=dflex', 'date=2026-02-30', 'date=2026-10-27&date=2026-10-28', 'unexpected=1']) {
                const response = await fetch(`${base}/api/meals/refresh?${query}`, { headers });
                assert.equal(response.status, 400);
                assert.equal(response.headers.get('cache-control'), 'no-store');
            }
        });
        await t.test('notice detail category rejects unlisted or repeated values before upstream access', async () => {
            for (const query of ['category=all', 'category=', 'category=general&category=bid']) {
                const response = await fetch(`${base}/api/scrape/216037?${query}`);
                assert.equal(response.status, 400);
                assert.equal(response.headers.get('cache-control'), 'no-store');
            }
        });
        await t.test('unconfigured push reports unavailable instead of accepting subscriptions', async () => {
            const response = await fetch(`${base}/api/subscribe`, {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                    endpoint: 'https://fcm.googleapis.com/fcm/send/route-test-not-a-real-subscription',
                    keys: { p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64)]).toString('base64url'), auth: Buffer.alloc(16).toString('base64url') },
                }),
            });
            assert.equal(response.status, 503);
            assert.equal((await response.json()).error, 'Notifications not configured');
        });
        await t.test('authenticated cron reports missing push configuration without contacting upstream', async () => {
            const response = await fetch(`${base}/api/notify`, { headers: { authorization: 'Bearer local-test-secret-0123456789' } });
            assert.equal(response.status, 503);
            assert.equal((await response.json()).error, 'Notifications not configured');
        });
    } finally {
        app.kill('SIGTERM');
    }
});
