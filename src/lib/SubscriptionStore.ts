import { createHash } from 'node:crypto';
import { validPushSubscription } from './RequestSecurity';
import type { PushSubscription } from './PushService';

export class NotificationStoreError extends Error {}
export class SubscriptionCapacityError extends Error {}

export interface StoredSubscription extends PushSubscription {
    id: string;
    createdAt: number;
}

export interface PendingNotice {
    id: string;
    title: string;
    discoveredAt: number;
}

// Small atomic scripts keep the lease check and the state change inseparable.
const UPSERT = `-- subscription-upsert
local previous = redis.call('HGET', KEYS[1], ARGV[1])
if not previous and redis.call('HLEN', KEYS[1]) >= 1000 then return 0 end
local value = cjson.decode(ARGV[2])
if previous then value.createdAt = cjson.decode(previous).createdAt end
redis.call('HSET', KEYS[1], ARGV[1], cjson.encode(value))
return 1`;

const OBSERVE = `-- notice-observe
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return {-1, 0} end
local initial = redis.call('HEXISTS', KEYS[3], 'initialized') == 0
local added = 0
for _, notice in ipairs(cjson.decode(ARGV[2])) do
    if redis.call('SADD', KEYS[2], notice.id) == 1 and not initial then
        redis.call('HSET', KEYS[5], notice.id, cjson.encode(notice))
        redis.call('RPUSH', KEYS[4], notice.id)
        added = added + 1
    end
end
redis.call('HSET', KEYS[3], 'initialized', '1', 'lastObservedId', ARGV[3], 'checkedAt', ARGV[4])
return {initial and 1 or 0, added}`;

const RENEW = `-- lease-renew
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
return redis.call('EXPIRE', KEYS[1], 90)`;

const RELEASE = `-- lease-release
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
return redis.call('DEL', KEYS[1])`;

const RECORD = `-- delivery-record
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
for i = 2, #ARGV do redis.call('SADD', KEYS[2], ARGV[i]) end
return 1`;

const COMPLETE = `-- notice-complete
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('LREM', KEYS[2], 1, ARGV[2])
redis.call('HDEL', KEYS[3], ARGV[2])
redis.call('EXPIRE', KEYS[4], 2592000)
return 1`;

const DEFER = `-- notice-defer
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
if redis.call('LREM', KEYS[2], 1, ARGV[2]) == 1 then
    redis.call('RPUSH', KEYS[2], ARGV[2])
end
return 1`;

export class SubscriptionStore {
    private readonly url: string;
    private readonly token: string;
    private syncToken: string | null = null;
    public readonly namespace: string;

    constructor(private readonly fetcher: typeof fetch = fetch) {
        const url = process.env.KV_REST_API_URL;
        const token = process.env.KV_REST_API_TOKEN;
        if (!url || !token) throw new NotificationStoreError('Notification storage not configured');
        try {
            const parsed = new URL(url);
            if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.upstash.io') ||
                parsed.username || parsed.password || parsed.search || parsed.hash || parsed.port || parsed.pathname !== '/') throw new Error();
            this.url = parsed.href;
        } catch { throw new NotificationStoreError('Invalid notification storage configuration'); }
        this.token = token;
        this.namespace = `dongguk-notice:push:${process.env.VERCEL_ENV || 'development'}:v1`;
    }

    private key(name: string): string { return `${this.namespace}:${name}`; }

    private async command<T>(...command: (string | number)[]): Promise<T> {
        try {
            const headers: Record<string, string> = { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' };
            if (this.syncToken) headers['upstash-sync-token'] = this.syncToken;
            const response = await this.fetcher(this.url, {
                method: 'POST', headers, body: JSON.stringify(command), cache: 'no-store',
                redirect: 'error', signal: AbortSignal.timeout(4_000),
            });
            if (!response.ok) throw new Error();
            const body = await response.json();
            if (!body || typeof body !== 'object' || 'error' in body || !('result' in body)) throw new Error();
            this.syncToken = response.headers.get('upstash-sync-token') || this.syncToken;
            return body.result as T;
        } catch {
            // Provider errors can contain credentials and private subscription material.
            throw new NotificationStoreError('Notification storage unavailable');
        }
    }

    private eval<T>(script: string, keys: string[], args: (string | number)[]): Promise<T> {
        return this.command<T>('EVAL', script, keys.length, ...keys.map(key => this.key(key)), ...args);
    }

    public static subscriptionId(endpoint: string): string {
        return createHash('sha256').update(endpoint).digest('hex');
    }

    private parseSubscription(raw: string): StoredSubscription {
        try {
            const value: StoredSubscription = JSON.parse(raw);
            if (!validPushSubscription(value) || value.id !== SubscriptionStore.subscriptionId(value.endpoint) ||
                !Number.isFinite(value.createdAt)) throw new Error();
            return value;
        } catch { throw new NotificationStoreError('Invalid stored subscription'); }
    }

    public async upsert(subscription: PushSubscription): Promise<string> {
        if (!validPushSubscription(subscription)) throw new Error('Invalid push subscription');
        const id = SubscriptionStore.subscriptionId(subscription.endpoint);
        const value: StoredSubscription = { ...subscription, id, createdAt: Date.now() };
        const result = await this.eval<number>(UPSERT, ['subscriptions'], [id, JSON.stringify(value)]);
        if (result !== 1) throw new SubscriptionCapacityError('Subscription capacity reached');
        return id;
    }

    public async remove(endpoint: string): Promise<void> {
        await this.command('HDEL', this.key('subscriptions'), SubscriptionStore.subscriptionId(endpoint));
    }

    public async get(id: string): Promise<StoredSubscription | null> {
        if (!/^[a-f0-9]{64}$/.test(id)) throw new Error('Invalid subscription ID');
        const raw = await this.command<string | null>('HGET', this.key('subscriptions'), id);
        return raw === null ? null : this.parseSubscription(raw);
    }

    public async list(): Promise<StoredSubscription[]> {
        const values = await this.command<string[]>('HVALS', this.key('subscriptions'));
        if (!Array.isArray(values) || values.length > 1000) throw new NotificationStoreError('Invalid stored subscriptions');
        return values.map(raw => this.parseSubscription(raw));
    }

    public async acquire(token: string): Promise<boolean> {
        return await this.command('SET', this.key('lock'), token, 'NX', 'EX', 90) === 'OK';
    }

    public async renew(token: string): Promise<void> {
        if (await this.eval(RENEW, ['lock'], [token]) !== 1) throw new NotificationStoreError('Notification lease lost');
    }

    public async release(token: string): Promise<void> {
        await this.eval(RELEASE, ['lock'], [token]);
    }

    public async observe(token: string, notices: PendingNotice[], latestId: string): Promise<{ initialized: boolean; discovered: number }> {
        const result = await this.eval<[number, number]>(OBSERVE, ['lock', 'seen', 'cursor', 'pending', 'notices'],
            [token, JSON.stringify(notices), latestId, Date.now()]);
        if (result[0] === -1) throw new NotificationStoreError('Notification lease lost');
        return { initialized: result[0] === 1, discovered: result[1] };
    }

    public async pending(): Promise<PendingNotice[]> {
        const ids = await this.command<string[]>('LRANGE', this.key('pending'), 0, 19);
        if (!ids.length) return [];
        const values = await this.command<(string | null)[]>('HMGET', this.key('notices'), ...ids);
        try {
            return values.map((raw, index) => {
                if (!raw) throw new Error();
                const value: PendingNotice = JSON.parse(raw);
                if (value.id !== ids[index] || !/^\d{1,20}$/.test(value.id) ||
                    typeof value.title !== 'string' || !Number.isFinite(value.discoveredAt)) throw new Error();
                return value;
            });
        } catch { throw new NotificationStoreError('Invalid pending notice'); }
    }

    public async completed(noticeId: string): Promise<Set<string>> {
        return new Set(await this.command<string[]>('SMEMBERS', this.key(`delivered:${noticeId}`)));
    }

    public async record(token: string, noticeId: string, ids: string[]): Promise<void> {
        if (!ids.length) return;
        if (await this.eval(RECORD, ['lock', `delivered:${noticeId}`], [token, ...ids]) !== 1) {
            throw new NotificationStoreError('Notification lease lost');
        }
    }

    public async complete(token: string, noticeId: string): Promise<void> {
        if (await this.eval(COMPLETE, ['lock', 'pending', 'notices', `delivered:${noticeId}`], [token, noticeId]) !== 1) {
            throw new NotificationStoreError('Notification lease lost');
        }
    }

    public async defer(token: string, noticeId: string): Promise<void> {
        if (await this.eval(DEFER, ['lock', 'pending'], [token, noticeId]) !== 1) {
            throw new NotificationStoreError('Notification lease lost');
        }
    }

    public async pendingCount(): Promise<number> {
        return this.command<number>('LLEN', this.key('pending'));
    }
}
