import { timingSafeEqual } from 'node:crypto';

const UNIVERSITY_ORIGIN = 'https://www.dongguk.edu';
const BID_ORIGIN = 'https://gm.dongguk.edu';
const DORM_ORIGIN = 'https://dorm.dongguk.edu';
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

export function universityDownloadUrl(value: string): URL {
    if (value.length > 4096) throw new Error('Invalid download URL');
    const url = new URL(value);
    const dormDownload = url.origin === DORM_ORIGIN && value.trim() === value && !value.includes('#') && value.startsWith(`${DORM_ORIGIN}/cmmn/fileDown.do?`) &&
        [...url.searchParams.keys()].length === 3 && ['filename', 'filepath', 'filerealname'].every(key => url.searchParams.getAll(key).length === 1) &&
        /^\/dorm\/files\/article\/food\/\d{1,20}\/$/.test(url.searchParams.get('filepath') ?? '') &&
        /^[^\u0000-\u001f\u007f/\\]{1,256}\.pdf$/i.test(url.searchParams.get('filename') ?? '') &&
        /^[A-Za-z0-9_-]{1,128}\.pdf$/i.test(url.searchParams.get('filerealname') ?? '');
    const allowedOrigin = url.origin === UNIVERSITY_ORIGIN || (url.origin === BID_ORIGIN && /^\/gm\/files\/article\/bid\/\d{1,20}\/$/.test(url.searchParams.get('filepath') ?? '')) || dormDownload;
    if (!allowedOrigin || url.username || url.password ||
        url.pathname !== '/cmmn/fileDown.do' || url.hash) {
        throw new Error('Invalid download URL');
    }
    return url;
}

export function universityAttachmentFromScript(value: string, origin = UNIVERSITY_ORIGIN): { name: string; url: string } | null {
    const match = value.match(/\bdownGO\(\s*'((?:\\.|[^'\\])*)'\s*,\s*'((?:\\.|[^'\\])*)'\s*,\s*'((?:\\.|[^'\\])*)'\s*\)/);
    if (!match) return null;
    const [name, filepath, filerealname] = match.slice(1).map(part => part.replace(/\\(['\\])/g, '$1'));
    if (!name || !filepath || !filerealname) return null;
    const url = new URL('/cmmn/fileDown.do', origin);
    url.search = new URLSearchParams({ filename: name, filepath, filerealname }).toString();
    try {
        return { name, url: universityDownloadUrl(url.href).href };
    } catch { return null; }
}

export async function fetchUniversityAttachment(value: string, fetcher: typeof fetch = fetch): Promise<Response> {
    let url = universityDownloadUrl(value);
    const signal = AbortSignal.timeout(10_000);
    for (let redirects = 0; redirects <= 3; redirects++) {
        const response = await fetcher(url, {
            redirect: 'manual', signal, headers: { Referer: url.origin },
        });
        if (response.status >= 300 && response.status < 400) {
            await response.body?.cancel();
            const location = response.headers.get('location');
            if (!location || redirects === 3) throw new Error('Invalid upstream redirect');
            url = universityDownloadUrl(new URL(location, url).href);
            continue;
        }
        if (!response.ok || !response.body) {
            await response.body?.cancel();
            throw new Error('Attachment unavailable');
        }
        if (Number(response.headers.get('content-length')) > MAX_ATTACHMENT_BYTES) {
            await response.body.cancel();
            throw new Error('Attachment too large');
        }
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let bytes = 0;
        try {
            while (bytes < 512) {
                const { done, value: chunk } = await reader.read();
                if (done) break;
                bytes += chunk.byteLength;
                if (bytes > MAX_ATTACHMENT_BYTES) throw new Error('Attachment too large');
                chunks.push(chunk);
            }
        } catch (error) {
            await reader.cancel();
            throw error;
        }
        const contentType = response.headers.get('content-type') || 'application/octet-stream';
        const prefix = Buffer.concat(chunks).subarray(0, 512).toString('utf8').trimStart();
        if (!bytes || /^text\/html\b/i.test(contentType) || /^<(?:!doctype\s+html|html|head|body|script)\b/i.test(prefix)) {
            await reader.cancel();
            throw new Error('Upstream returned an HTML error page');
        }
        const limited = new ReadableStream<Uint8Array>({
            start(controller) { for (const chunk of chunks) controller.enqueue(chunk); },
            async pull(controller) {
                try {
                    const { done, value: chunk } = await reader.read();
                    if (done) { controller.close(); return; }
                    bytes += chunk.byteLength;
                    if (bytes > MAX_ATTACHMENT_BYTES) throw new Error('Attachment too large');
                    controller.enqueue(chunk);
                } catch (error) {
                    await reader.cancel();
                    controller.error(error);
                }
            },
            cancel(reason) { return reader.cancel(reason); },
        });
        const headers = new Headers({ 'content-type': contentType });
        const length = response.headers.get('content-length');
        if (length && !response.headers.has('content-encoding')) headers.set('content-length', length);
        return new Response(limited, { headers });
    }
    throw new Error('Attachment unavailable');
}

export function safeDownloadName(value: string): string {
    return value.replace(/[\u0000-\u001f\u007f"\\/]/g, '_').trim().slice(0, 180) || 'download';
}

export function validCronAuthorization(header: string | null, secret: string | undefined): boolean {
    if (!secret || secret.length < 16 || !header) return false;
    const expected = Buffer.from(`Bearer ${secret}`);
    const received = Buffer.from(header);
    return expected.length === received.length && timingSafeEqual(expected, received);
}

export function validPushEndpoint(value: unknown): value is string {
    if (typeof value !== 'string' || value.length > 4096) return false;
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash &&
            (url.hostname === 'fcm.googleapis.com' || url.hostname === 'web.push.apple.com' ||
                url.hostname === 'updates.push.services.mozilla.com' || url.hostname.endsWith('.push.services.mozilla.com'));
    } catch { return false; }
}

export interface ValidPushSubscription {
    endpoint: string;
    keys: { p256dh: string; auth: string };
}

export function validPushSubscription(value: unknown): value is ValidPushSubscription {
    if (!value || typeof value !== 'object') return false;
    const sub = value as Partial<ValidPushSubscription>;
    if (!validPushEndpoint(sub.endpoint) || !sub.keys) return false;
    const { p256dh, auth } = sub.keys;
    if (typeof p256dh !== 'string' || typeof auth !== 'string' ||
        !/^[A-Za-z0-9_-]{87}=?$/.test(p256dh) || !/^[A-Za-z0-9_-]{22}={0,2}$/.test(auth)) return false;
    const key = Buffer.from(p256dh, 'base64url');
    return key.length === 65 && key[0] === 4 && Buffer.from(auth, 'base64url').length === 16;
}

export async function boundedJson(request: Request, maxBytes = 8192): Promise<unknown> {
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
        throw new Error('JSON required');
    }
    if (Number(request.headers.get('content-length')) > maxBytes || !request.body) throw new Error('Invalid body');
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            total += value.byteLength;
            if (total > maxBytes) throw new Error('Body too large');
            chunks.push(value);
        }
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } finally {
        await reader.cancel();
    }
}
