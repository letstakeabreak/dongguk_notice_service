import { createHash, randomUUID } from 'node:crypto';
import type { Meal, WeeklyMealDocument, WeeklyMealProvider } from '../types/meals';

const FRESH_MS = 60 * 60 * 1000;
const TTL_SECONDS = 7 * 24 * 60 * 60;
const MAX_DOCUMENT_BYTES = 64 * 1024;
const LOCK_SECONDS = 120;
const RETRY_MS = 60 * 1000;

export class MealDocumentStoreError extends Error {}
export class MealDocumentBusyError extends MealDocumentStoreError {}

interface Snapshot {
    document: WeeklyMealDocument;
    fingerprint: string;
    fetchedAt: string;
    lastCheckedAt: string;
}
interface Attempt { at: string; error: boolean; requestedDate?: string }
export interface CachedMealDocument extends Snapshot {
    lastAttemptAt: string;
    stale: boolean;
    refreshError: boolean;
    state: 'fresh' | 'refreshed' | 'stale' | 'busy';
    storage: 'redis' | 'memory';
}
type Loader = (previous?: WeeklyMealDocument) => Promise<WeeklyMealDocument>;
type MemoryValue = { value: string; expires: number };
const memory = new Map<string, MemoryValue>();

const SAVE = `-- meal-document-save
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
local previous = redis.call('GET', KEYS[2])
if not previous or cjson.decode(previous).document.week.start <= ARGV[4] then
    redis.call('SET', KEYS[2], ARGV[2], 'EX', ARGV[5])
end
redis.call('SET', KEYS[3], ARGV[2], 'EX', ARGV[5])
redis.call('SET', KEYS[4], ARGV[3], 'EX', ARGV[5])
return 1`;
const ATTEMPT = `-- meal-document-attempt
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[2], ARGV[2], 'EX', ARGV[3])
return 1`;
const RELEASE = `-- meal-document-release
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
return redis.call('DEL', KEYS[1])`;
const OCR_BUDGET = `-- meal-ocr-budget
local count = tonumber(redis.call('GET', KEYS[1]) or '0')
if count >= tonumber(ARGV[1]) then return 0 end
redis.call('INCR', KEYS[1])
redis.call('EXPIRE', KEYS[1], ARGV[2])
return 1`;

function validDate(value: unknown): value is string {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
function validText(value: unknown, maximum: number, allowEmpty = false): value is string {
    return typeof value === 'string' && value.length <= maximum && (allowEmpty || !!value.trim()) && !/[\u0000-\u001f\u007f\ufffd]/.test(value);
}
function validMeal(meal: Meal): boolean {
    if (!meal || typeof meal !== 'object' || !validText(meal.period, 40) || !validText(meal.corner, 100, true) ||
        !['available', 'closed', 'unavailable'].includes(meal.status) || !Array.isArray(meal.items) || meal.items.length > 15 ||
        !meal.items.every(item => validText(item, 150)) || !Array.isArray(meal.hours) || meal.hours.length > 3 ||
        !meal.hours.every(hour => validText(hour, 100))) return false;
    if (meal.price !== null && (!validText(meal.price, 20) || !/^(?:[1-9]\d{0,2}(?:,\d{3})*|[1-9]\d*)원$/.test(meal.price) ||
        Number(meal.price.replace(/\D/g, '')) > 50_000)) return false;
    if (meal.status === 'unavailable') return meal.items.length === 0;
    return meal.items.length > 0 && (meal.status === 'closed'
        ? meal.items.every(item => item === '휴무') : !meal.items.some(item => item === '휴무'));
}
function validExtractedDays(document: WeeklyMealDocument, provider: WeeklyMealProvider): boolean {
    const text = document.text;
    if (text === undefined) return document.days === undefined;
    if (!text || typeof text !== 'object' || !['ready', 'pending', 'unavailable'].includes(text.status) ||
        !['pdf-text', 'google-vision', 'none'].includes(text.method) || typeof text.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(text.fingerprint) ||
        text.reason !== undefined && !validText(text.reason, 120) ||
        text.method !== 'none' && text.method !== (provider === 'dflex' ? 'pdf-text' : 'google-vision')) return false;
    if (text.status !== 'ready') return document.days === undefined;
    if (text.method === 'none' || !Array.isArray(document.days)) return false;
    const count = (Date.parse(document.week.end) - Date.parse(document.week.start)) / 86_400_000 + 1;
    return document.days.length === count && document.days.every((day, index) => {
        const expected = new Date(Date.parse(document.week.start) + index * 86_400_000).toISOString().slice(0, 10);
        if (!day || day.date !== expected || !Array.isArray(day.meals) || !day.meals.length || day.meals.length > 20 || !day.meals.every(validMeal)) return false;
        return new Set(day.meals.map(meal => meal.period + '\0' + meal.corner)).size === day.meals.length;
    });
}
function validDocument(document: WeeklyMealDocument, provider: WeeklyMealProvider): boolean {
    if (!document || typeof document !== 'object' || !validDate(document.week?.start) || !validDate(document.week?.end) ||
        document.week.end < document.week.start || Date.parse(document.week.end) - Date.parse(document.week.start) > 6 * 86_400_000 ||
        !validDate(document.publishedDate) || typeof document.title !== 'string' || !document.title || document.title.length > 1000 ||
        !Array.isArray(document.images) || document.images.length < 1 || document.images.length > 3 ||
        !Array.isArray(document.attachments) || document.attachments.length > 3 || !validExtractedDays(document, provider)) return false;
    const origin = provider === 'namsan' ? 'https://dorm.dongguk.edu' : 'https://www.dongguk.edu';
    const board = provider === 'namsan' ? 'food' : 'FOODDFLEX';
    try {
        const url = new URL(document.sourceUrl);
        return url.origin === origin && !url.username && !url.password && !url.search && !url.hash &&
            new RegExp(`^/article/${board}/detail/\\d{1,20}$`).test(url.pathname) &&
            [...document.images, ...document.attachments].every(item => typeof item.url === 'string' && item.url.length <= 4096 &&
                new URL(item.url).origin === origin && new URL(item.url).protocol === 'https:');
    } catch { return false; }
}
function weekKeys(date: string): string[] {
    return Array.from({ length: 7 }, (_, offset) => new Date(Date.parse(date) - offset * 86_400_000).toISOString().slice(0, 10));
}

export class MealDocumentStore {
    private readonly url: string | null;
    private readonly token: string | null;
    private syncToken: string | null = null;
    public readonly namespace: string;
    public readonly storage: 'redis' | 'memory';

    constructor(private readonly fetcher: typeof fetch = fetch, private readonly now: () => number = () => Date.now()) {
        const url = process.env.KV_REST_API_URL;
        const token = process.env.KV_REST_API_TOKEN;
        this.namespace = `dongguk-notice:meals:${process.env.VERCEL_ENV || 'development'}:v1`;
        if (!url && !token && process.env.NODE_ENV !== 'production' && !['production', 'preview'].includes(process.env.VERCEL_ENV || '')) {
            this.url = this.token = null;
            this.storage = 'memory';
            return;
        }
        try {
            const parsed = new URL(url || '');
            if (!token || parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.upstash.io') || parsed.username || parsed.password ||
                parsed.search || parsed.hash || parsed.port || parsed.pathname !== '/') throw new Error();
            this.url = parsed.href;
            this.token = token;
            this.storage = 'redis';
        } catch { throw new MealDocumentStoreError('Meal storage not configured'); }
    }

    public static resetMemoryForTests(): void { memory.clear(); }
    /** All deployment environments share one 20-request monthly OCR budget. */
    public async reserveOcrRequest(): Promise<boolean> {
        const key = `dongguk-notice:meals:ocr:v1:${new Date(this.now()).toISOString().slice(0, 7)}`;
        if (this.storage === 'redis') return await this.command('EVAL', OCR_BUDGET, 1, key, 20, 35 * 86400) === 1;
        const count = Number(this.memoryGet(key) || 0);
        if (count >= 20) return false;
        this.memorySet(key, String(count + 1), 35 * 86400);
        return true;
    }
    private key(provider: WeeklyMealProvider, name: string): string { return `${this.namespace}:${provider}:${name}`; }
    private memoryGet(key: string): string | null {
        const value = memory.get(key);
        if (!value || value.expires <= this.now()) { memory.delete(key); return null; }
        return value.value;
    }
    private memorySet(key: string, value: string, seconds = TTL_SECONDS): void {
        memory.set(key, { value, expires: this.now() + seconds * 1000 });
    }
    private async command<T>(...command: (string | number)[]): Promise<T> {
        try {
            const headers: Record<string, string> = { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' };
            if (this.syncToken) headers['upstash-sync-token'] = this.syncToken;
            const response = await this.fetcher(this.url!, {
                method: 'POST', headers, body: JSON.stringify(command), cache: 'no-store',
                redirect: 'error', signal: AbortSignal.timeout(4000),
            });
            if (!response.ok) throw new Error();
            const body = await response.json();
            if (!body || typeof body !== 'object' || 'error' in body || !('result' in body)) throw new Error();
            this.syncToken = response.headers.get('upstash-sync-token') || this.syncToken;
            return body.result as T;
        } catch { throw new MealDocumentStoreError('Meal storage unavailable'); }
    }
    private async read(provider: WeeklyMealProvider, date: string): Promise<{ snapshot: Snapshot | null; attempt: Attempt | null }> {
        const names = ['latest', ...weekKeys(date).map(day => `week:${day}`), 'attempt'];
        const keys = names.map(name => this.key(provider, name));
        const raw = this.storage === 'memory' ? keys.map(key => this.memoryGet(key)) : await this.command<(string | null)[]>('MGET', ...keys);
        try {
            if (!Array.isArray(raw) || raw.length !== keys.length) throw new Error();
            const snapshots = raw.slice(0, -1).flatMap(value => {
                if (value === null) return [];
                if (typeof value !== 'string' || Buffer.byteLength(value) > MAX_DOCUMENT_BYTES) throw new Error();
                const snapshot: Snapshot = JSON.parse(value);
                if (!validDocument(snapshot.document, provider) || !/^[a-f0-9]{64}$/.test(snapshot.fingerprint) ||
                    !Number.isFinite(Date.parse(snapshot.fetchedAt)) || !Number.isFinite(Date.parse(snapshot.lastCheckedAt))) throw new Error();
                return [snapshot];
            });
            const attempt: Attempt | null = raw.at(-1) ? JSON.parse(raw.at(-1)!) : null;
            if (attempt && (typeof attempt.error !== 'boolean' || !Number.isFinite(Date.parse(attempt.at)) ||
                attempt.requestedDate !== undefined && !validDate(attempt.requestedDate))) throw new Error();
            const matching = snapshots.find(item => date >= item.document.week.start && date <= item.document.week.end);
            return { snapshot: matching ?? snapshots[0] ?? null, attempt };
        } catch { throw new MealDocumentStoreError('Invalid stored meal document'); }
    }
    private async acquire(provider: WeeklyMealProvider, token: string): Promise<boolean> {
        const key = this.key(provider, 'lock');
        if (this.storage === 'redis') return await this.command('SET', key, token, 'NX', 'EX', LOCK_SECONDS) === 'OK';
        if (this.memoryGet(key)) return false;
        this.memorySet(key, token, LOCK_SECONDS);
        return true;
    }
    private async save(provider: WeeklyMealProvider, token: string, snapshot: Snapshot, attempt: Attempt): Promise<void> {
        const value = JSON.stringify(snapshot);
        if (Buffer.byteLength(value) > MAX_DOCUMENT_BYTES) throw new MealDocumentStoreError('Meal document too large');
        const keys = ['lock', 'latest', `week:${snapshot.document.week.start}`, 'attempt'].map(name => this.key(provider, name));
        if (this.storage === 'redis') {
            if (await this.command('EVAL', SAVE, keys.length, ...keys, token, value, JSON.stringify(attempt), snapshot.document.week.start, TTL_SECONDS) !== 1) throw new MealDocumentStoreError('Meal refresh lease lost');
        } else {
            if (this.memoryGet(keys[0]) !== token) throw new MealDocumentStoreError('Meal refresh lease lost');
            const previous = this.memoryGet(keys[1]);
            if (!previous || JSON.parse(previous).document.week.start <= snapshot.document.week.start) this.memorySet(keys[1], value);
            this.memorySet(keys[2], value);
            this.memorySet(keys[3], JSON.stringify(attempt));
        }
    }
    private async recordFailure(provider: WeeklyMealProvider, token: string, attempt: Attempt): Promise<void> {
        const keys = ['lock', 'attempt'].map(name => this.key(provider, name));
        if (this.storage === 'redis') {
            if (await this.command('EVAL', ATTEMPT, keys.length, ...keys, token, JSON.stringify(attempt), TTL_SECONDS) !== 1) throw new MealDocumentStoreError('Meal refresh lease lost');
        } else if (this.memoryGet(keys[0]) === token) this.memorySet(keys[1], JSON.stringify(attempt));
    }
    private async release(provider: WeeklyMealProvider, token: string): Promise<void> {
        const key = this.key(provider, 'lock');
        if (this.storage === 'redis') await this.command('EVAL', RELEASE, 1, key, token);
        else if (this.memoryGet(key) === token) memory.delete(key);
    }
    private result(snapshot: Snapshot, attempt: Attempt | null, state: CachedMealDocument['state']): CachedMealDocument {
        const refreshError = !!attempt?.error && Date.parse(attempt.at) >= Date.parse(snapshot.lastCheckedAt);
        const stale = refreshError || this.now() - Date.parse(snapshot.lastCheckedAt) >= FRESH_MS;
        return { ...snapshot, lastAttemptAt: attempt?.at ?? snapshot.lastCheckedAt, stale, refreshError, state: state === 'fresh' && stale ? 'stale' : state, storage: this.storage };
    }

    public async getOrRefresh(provider: WeeklyMealProvider, date: string, loader: Loader, { force = false }: { force?: boolean } = {}): Promise<CachedMealDocument> {
        if (!['namsan', 'dflex'].includes(provider) || !validDate(date)) throw new Error('Invalid meal cache request');
        let cached = await this.read(provider, date);
        if (!force && !cached.snapshot && cached.attempt?.error && this.now() - Date.parse(cached.attempt.at) < RETRY_MS) throw new MealDocumentStoreError('Meal source unavailable');
        if (!force && cached.snapshot && ((date >= cached.snapshot.document.week.start || cached.attempt?.requestedDate === date && !cached.attempt.error) && this.now() - Date.parse(cached.snapshot.lastCheckedAt) < FRESH_MS ||
            cached.attempt?.error && this.now() - Date.parse(cached.attempt.at) < RETRY_MS)) return this.result(cached.snapshot, cached.attempt, 'fresh');
        const token = randomUUID();
        if (!await this.acquire(provider, token)) {
            if (cached.snapshot) return this.result(cached.snapshot, cached.attempt, 'busy');
            throw new MealDocumentBusyError('Meal refresh in progress');
        }
        try {
            cached = await this.read(provider, date);
            if (!force && cached.snapshot && (date >= cached.snapshot.document.week.start || cached.attempt?.requestedDate === date && !cached.attempt.error) && this.now() - Date.parse(cached.snapshot.lastCheckedAt) < FRESH_MS) return this.result(cached.snapshot, cached.attempt, 'fresh');
            const document = await loader(cached.snapshot?.document);
            if (!validDocument(document, provider)) throw new Error('Invalid meal document');
            const at = new Date(this.now()).toISOString();
            const fingerprint = createHash('sha256').update(JSON.stringify(document)).digest('hex');
            const snapshot = { document, fingerprint, fetchedAt: cached.snapshot?.fingerprint === fingerprint ? cached.snapshot.fetchedAt : at, lastCheckedAt: at };
            const attempt = { at, error: false, requestedDate: date };
            await this.save(provider, token, snapshot, attempt);
            return this.result(snapshot, attempt, 'refreshed');
        } catch {
            const attempt = { at: new Date(this.now()).toISOString(), error: true, requestedDate: date };
            await this.recordFailure(provider, token, attempt);
            if (cached.snapshot) return this.result(cached.snapshot, attempt, 'stale');
            throw new MealDocumentStoreError('Meal source unavailable');
        } finally { await this.release(provider, token); }
    }
}

let store: MealDocumentStore | undefined;
export function getMealDocumentStore(): MealDocumentStore { return store ??= new MealDocumentStore(); }
