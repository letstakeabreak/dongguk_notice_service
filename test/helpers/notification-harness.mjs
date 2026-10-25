import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '../..');

// Deterministic Redis protocol double. No provider, browser, or push network is used.
export class FakeRedis {
    strings = new Map(); hashes = new Map(); sets = new Map(); lists = new Map();
    calls = []; fail = null; syncHeaders = []; expirations = new Map();
    hash(key) { if (!this.hashes.has(key)) this.hashes.set(key, new Map()); return this.hashes.get(key); }
    set(key) { if (!this.sets.has(key)) this.sets.set(key, new Set()); return this.sets.get(key); }
    list(key) { if (!this.lists.has(key)) this.lists.set(key, []); return this.lists.get(key); }
    fetch = async (_url, options) => {
        const command = JSON.parse(options.body);
        this.calls.push(command);
        this.syncHeaders.push(options.headers['upstash-sync-token']);
        if (this.fail?.(command)) throw new Error('private provider details must not escape');
        const result = this.execute(command);
        return new Response(JSON.stringify({ result }), { headers: { 'upstash-sync-token': String(this.calls.length) } });
    };
    execute([name, ...args]) {
        if (name === 'SET') {
            const [key, value, mode, , ttl] = args;
            if (mode === 'NX' && this.strings.has(key)) return null;
            this.strings.set(key, value); this.expirations.set(key, Number(ttl)); return 'OK';
        }
        if (name === 'HDEL') return Number(this.hash(args[0]).delete(args[1]));
        if (name === 'HGET') return this.hash(args[0]).get(args[1]) ?? null;
        if (name === 'HVALS') return [...this.hash(args[0]).values()];
        if (name === 'HMGET') return args.slice(1).map(id => this.hash(args[0]).get(id) ?? null);
        if (name === 'LRANGE') return this.list(args[0]).slice(Number(args[1]), Number(args[2]) + 1);
        if (name === 'LLEN') return this.list(args[0]).length;
        if (name === 'SMEMBERS') return [...this.set(args[0])];
        if (name !== 'EVAL') throw new Error(`Unsupported test command ${name}`);
        const [script, keyCount, ...rest] = args;
        const keys = rest.slice(0, Number(keyCount)), values = rest.slice(Number(keyCount));
        if (script.startsWith('-- subscription-upsert')) {
            const hash = this.hash(keys[0]), [id, raw] = values, previous = hash.get(id);
            if (!previous && hash.size >= 1000) return 0;
            const value = JSON.parse(raw);
            if (previous) value.createdAt = JSON.parse(previous).createdAt;
            hash.set(id, JSON.stringify(value)); return 1;
        }
        if (this.strings.get(keys[0]) !== values[0]) return script.startsWith('-- notice-observe') ? [-1, 0] : 0;
        if (script.startsWith('-- lease-renew')) { this.expirations.set(keys[0], 90); return 1; }
        if (script.startsWith('-- lease-release')) { this.strings.delete(keys[0]); return 1; }
        if (script.startsWith('-- notice-observe')) {
            const initial = !this.hash(keys[2]).has('initialized'); let added = 0;
            for (const notice of JSON.parse(values[1])) {
                const seen = this.set(keys[1]);
                if (seen.has(notice.id)) continue;
                seen.add(notice.id);
                if (!initial) { this.hash(keys[4]).set(notice.id, JSON.stringify(notice)); this.list(keys[3]).push(notice.id); added++; }
            }
            this.hash(keys[2]).set('initialized', '1');
            this.hash(keys[2]).set('lastObservedId', values[2]);
            this.hash(keys[2]).set('checkedAt', values[3]);
            return [Number(initial), added];
        }
        if (script.startsWith('-- delivery-record')) { for (const id of values.slice(1)) this.set(keys[1]).add(id); return 1; }
        if (script.startsWith('-- notice-complete')) {
            const queue = this.list(keys[1]), index = queue.indexOf(values[1]);
            if (index >= 0) queue.splice(index, 1);
            this.hash(keys[2]).delete(values[1]); this.expirations.set(keys[3], 2592000); return 1;
        }
        if (script.startsWith('-- notice-defer')) {
            const queue = this.list(keys[1]), index = queue.indexOf(values[1]);
            if (index >= 0) { queue.splice(index, 1); queue.push(values[1]); }
            return 1;
        }
        throw new Error('Unsupported test script');
    }
}

export function notificationHarness({ redis = new FakeRedis(), send = async () => {}, configured = true, configure = () => {}, clock = () => Date.now(), env = {}, source } = {}) {
    const cache = new Map();
    const environment = { KV_REST_API_URL: 'https://fixture.upstash.io', KV_REST_API_TOKEN: 'fixture-only', VERCEL_ENV: 'test', ...env };
    if (configured) Object.assign(environment, { NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'fixture-only', VAPID_PRIVATE_KEY: 'fixture-only' });
    class FixtureDate extends Date { static now() { return clock(); } }
    function load(relative) {
        const file = path.resolve(root, relative);
        if (cache.has(file)) return cache.get(file).exports;
        const commonJsModule = { exports: {} }; cache.set(file, commonJsModule);
        const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
        vm.runInNewContext(code, {
            module: commonJsModule, exports: commonJsModule.exports, Buffer, URL, Request, Response, Headers, AbortSignal, setTimeout, clearTimeout, Date: FixtureDate,
            process: { env: environment }, fetch: redis.fetch, console: { error() {} },
            require(name) {
                if (name === 'web-push') return { setVapidDetails: configure, sendNotification: send };
                if (name === '@/lib/NoticeScraper' && source) return { NoticeScraper: class { fetchGeneralNotices(count) { return source(count); } } };
                if (name === 'next/server') return { NextResponse: { json: (body, init) => new Response(JSON.stringify(body), { ...init, headers: { 'content-type': 'application/json', ...init?.headers } }) } };
                if (name.startsWith('@/')) return load(`src/${name.slice(2)}.ts`);
                if (name.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(file), `${name}.ts`)));
                return require(name);
            },
        }, { filename: relative });
        return commonJsModule.exports;
    }
    const { PushService, PushConfigurationError } = load('src/lib/PushService.ts');
    const { SubscriptionStore, NotificationStoreError, SubscriptionCapacityError } = load('src/lib/SubscriptionStore.ts');
    const { runNotificationCheck } = load('src/lib/NotificationRunner.ts');
    return { redis, load, PushService, PushConfigurationError, SubscriptionStore, NotificationStoreError, SubscriptionCapacityError, runNotificationCheck };
}

export const subscription = id => ({
    endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
    keys: { p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64)]).toString('base64url'), auth: Buffer.alloc(16).toString('base64url') },
});
export const notice = id => ({ id, title: `Fixture ${id}`, date: '2026.10.25', category: 'GENERALNOTICES', link: `https://www.dongguk.edu/article/GENERALNOTICES/detail/${id}` });
