// Admin-only local command: one explicit existing subscription, never a broadcast.
// Supply server environment securely; this script does not read or print env files.
// VERCEL_ENV=production node scripts/send-test-notification.mjs --subscription-id=<sha256> [--notice-id=<digits>]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';
const require = createRequire(import.meta.url);

async function main() {
    const args = process.argv.slice(2);
    const id = args.find(arg => arg.startsWith('--subscription-id='))?.slice('--subscription-id='.length);
    const noticeId = args.find(arg => arg.startsWith('--notice-id='))?.slice('--notice-id='.length);
    if (!/^[a-f0-9]{64}$/.test(id || '') || (noticeId !== undefined && !/^\d{1,20}$/.test(noticeId)) ||
        args.some(arg => !arg.startsWith('--subscription-id=') && !arg.startsWith('--notice-id='))) {
        throw new Error('An explicit --subscription-id=<64 lowercase hex characters> is required; optional --notice-id must be numeric.');
    }
    const root = path.resolve(import.meta.dirname, '..'), cache = new Map();
    function load(file) {
        if (cache.has(file)) return cache.get(file).exports;
        const commonJsModule = { exports: {} }; cache.set(file, commonJsModule);
        const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
        vm.runInNewContext(code, {
            module: commonJsModule, exports: commonJsModule.exports, process, Buffer, URL, fetch, AbortSignal,
            require(name) { return name.startsWith('.') ? load(path.resolve(path.dirname(file), `${name}.ts`)) : require(name); },
        }, { filename: file });
        return commonJsModule.exports;
    }
    const { PushService } = load(path.join(root, 'src/lib/PushService.ts'));
    const push = PushService.getInstance();
    const subscription = await push.store.get(id);
    if (!subscription) throw new Error('The specified subscription was not found in this environment.');
    const result = await push.sendNotification(subscription, {
        title: '동국공지 테스트 알림', body: '이 구독 한 곳에만 보낸 테스트 알림입니다.',
        url: noticeId ? `/?notice=${noticeId}` : '/', ...(noticeId ? { noticeId } : {}),
    });
    console.log(JSON.stringify({ scope: 'single-subscription', namespace: push.store.namespace, subscriptionId: id, result, deviceReceiptVerified: false }));
    if (result !== 'sent') process.exitCode = 1;
}
main().catch(error => {
    // All reachable application errors are sanitized; never print raw provider objects.
    console.error(error instanceof Error ? error.message : 'Single-subscription test failed');
    process.exitCode = 1;
});
