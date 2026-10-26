// Controlled production wiring check: synthetic CRUD, then baseline ONLY with zero subscriptions.
// Run with server environment via Node --env-file; never print values or push endpoints.
import fs from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { createECDH, randomBytes, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import ts from 'typescript';
const require = createRequire(import.meta.url), execute = promisify(execFile);
const root = path.resolve(import.meta.dirname, '../../../..');
const base = process.argv[2];
if (!base || new URL(base).hostname !== 'dongguk-notice-service-y5ffx2bu6-miros-projects-2a08ca58.vercel.app') throw new Error('This check is pinned to the reviewed staged deployment.');
process.env.VERCEL_ENV = 'production';
process.umask(0o077);
const report = { checkedAt: new Date().toISOString(), deployment: base, actualPushSent: false, observations: [] };
const output = path.join(import.meta.dirname, 'notification-runtime.json');
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'dongguk-runtime-private-'));
const cache = new Map();
function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const commonJsModule = { exports: {} }; cache.set(file, commonJsModule);
    const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    vm.runInNewContext(code, { module: commonJsModule, exports: commonJsModule.exports, process, Buffer, URL, fetch, AbortSignal,
        require(name) { return name.startsWith('.') ? load(path.resolve(path.dirname(file), `${name}.ts`)) : require(name); },
    });
    return commonJsModule.exports;
}
const { SubscriptionStore } = load(path.join(root, 'src/lib/SubscriptionStore.ts'));
const store = new SubscriptionStore();
let phase = 'initial-subscription-count';
function check(pass, label, details = {}) {
    report.observations.push({ label, pass: Boolean(pass), ...details });
    if (!pass) throw new Error('Controlled check failed');
}
let sequence = 0;
async function request(route, method, value, authorized = false) {
    const file = path.join(temp, String(sequence++));
    const curlArgs = ['--silent', '--show-error', '--max-time', '50', '--output', `${file}.response`, '--write-out', '%{http_code}'];
    if (method) curlArgs.push('--request', method);
    if (value !== undefined) {
        await fs.writeFile(`${file}.request`, JSON.stringify(value), { mode: 0o600 });
        curlArgs.push('--header', 'Content-Type: application/json', '--data-binary', `@${file}.request`);
    }
    if (authorized) {
        const secret = process.env.CRON_SECRET;
        if (!secret || !/^[\x21-\x7e]{16,512}$/.test(secret)) throw new Error('Cron configuration unavailable');
        await fs.writeFile(`${file}.authorization`, `Authorization: Bearer ${secret}\n`, { mode: 0o600 });
        curlArgs.push('--header', `@${file}.authorization`);
    }
    const { stdout } = await execute('npx', ['--yes', 'vercel@65.2.0', 'curl', route, '--deployment', base, '--', ...curlArgs], { cwd: root, timeout: 60_000, maxBuffer: 1024 * 1024 });
    return { status: Number(stdout.match(/(\d{3})\s*$/)?.[1]), body: JSON.parse(await fs.readFile(`${file}.response`, 'utf8')) };
}
try {
    const count = (await store.list()).length;
    report.initialSubscriptionCount = count;
    if (count !== 0) {
        report.skipped = 'Existing subscriptions: no synthetic registration and no authenticated cron request.';
        report.pass = true;
    } else {
        // Root confirmed GitHub cron secret is still absent for this controlled verification.
        const ecdh = createECDH('prime256v1'); ecdh.generateKeys();
        const synthetic = { endpoint: `https://fcm.googleapis.com/fcm/send/dongguk-runtime-verification-${randomUUID()}`, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') } };
        const id = SubscriptionStore.subscriptionId(synthetic.endpoint);
        try {
            phase = 'api-subscribe';
            const first = await request('/api/subscribe', 'POST', synthetic);
            check(first.status === 200 && first.body.success === true && first.body.subscriptionId === id, 'runtime-subscribe', { status: first.status });
            check((await new SubscriptionStore().get(id)) !== null, 'runtime-subscription-visible-from-new-store');
            phase = 'api-resubscribe';
            const repeated = await request('/api/subscribe', 'POST', synthetic);
            check(repeated.status === 200 && repeated.body.subscriptionId === id && (await store.list()).length === 1, 'runtime-resubscribe-deduplicates', { status: repeated.status });
        } finally {
            phase = 'api-delete';
            let deleted;
            try { deleted = await request('/api/subscribe', 'DELETE', { endpoint: synthetic.endpoint }); }
            finally {
                // Never leave a synthetic push target behind, even if runtime DELETE fails.
                if (await store.get(id)) { await store.remove(synthetic.endpoint); report.fallbackCleanupRequired = true; }
            }
            check(deleted?.status === 200 && deleted.body.success === true && !report.fallbackCleanupRequired, 'runtime-delete', { status: deleted?.status });
            check(await new SubscriptionStore().get(id) === null, 'runtime-subscription-deleted-durably');
        }
        phase = 'pre-cron-subscription-count';
        const beforeCron = (await new SubscriptionStore().list()).length;
        report.preCronSubscriptionCount = beforeCron;
        if (beforeCron !== 0) {
            report.cronSkipped = 'Subscriptions appeared: authenticated cron not requested.';
        } else {
            phase = 'runtime-cron-baseline';
            const cron = await request('/api/notify', 'GET', undefined, true);
            check(cron.status === 200 && cron.body.scope === 'GENERALNOTICES' && ['baseline', 'complete'].includes(cron.body.state) &&
                cron.body.subscribers === 0 && cron.body.pending === 0 && cron.body.sourceUnavailable === false &&
                cron.body.delivery.sent === 0 && cron.body.delivery.failed === 0, 'runtime-zero-subscriber-baseline', { status: cron.status, result: cron.body });
        }
        report.finalSubscriptionCount = (await new SubscriptionStore().list()).length;
        check(report.finalSubscriptionCount === 0, 'runtime-ends-with-zero-subscriptions');
        report.pass = true;
    }
} catch {
    report.pass = false; report.failurePhase = phase; process.exitCode = 1;
} finally {
    await fs.writeFile(output, JSON.stringify(report, null, 2) + '\n');
    await fs.rm(temp, { recursive: true, force: true });
    console.log(JSON.stringify(report));
}
