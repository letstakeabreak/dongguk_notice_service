import { timingSafeEqual } from 'node:crypto';

const UNIVERSITY_ORIGIN = 'https://www.dongguk.edu';
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

export function universityDownloadUrl(value: string): URL {
    if (value.length > 4096) throw new Error('Invalid download URL');
    const url = new URL(value);
    if (url.origin !== UNIVERSITY_ORIGIN || url.username || url.password ||
        url.pathname !== '/cmmn/fileDown.do' || url.hash) {
        throw new Error('Invalid download URL');
    }
    return url;
}

export async function fetchUniversityAttachment(value: string, fetcher: typeof fetch = fetch): Promise<Response> {
    let url = universityDownloadUrl(value);
    const signal = AbortSignal.timeout(10_000);
    for (let redirects = 0; redirects <= 3; redirects++) {
        const response = await fetcher(url, {
            redirect: 'manual', signal, headers: { Referer: UNIVERSITY_ORIGIN },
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
        let bytes = 0;
        const limited = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
            transform(chunk, controller) {
                bytes += chunk.byteLength;
                if (bytes > MAX_ATTACHMENT_BYTES) throw new Error('Attachment too large');
                controller.enqueue(chunk);
            },
        }));
        return new Response(limited, { headers: response.headers });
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
