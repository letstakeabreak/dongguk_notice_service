export type MealImageSource = 'namsan' | 'dflex';

export const MAX_MEAL_IMAGE_BYTES = 4 * 1024 * 1024;
const SOURCES = {
    namsan: { origin: 'https://dorm.dongguk.edu', path: '/ckeditor//food' },
    dflex: { origin: 'https://www.dongguk.edu', path: '/ckeditor//FOODDFLEX' },
} as const;

export function mealImageUrl(source: MealImageSource, value: string): URL {
    const config = SOURCES[source];
    if (!config || value.length > 4096 || value.trim() !== value || !value.startsWith(`${config.origin}/cmmn/fileView?`)) throw new Error('Invalid meal image URL');
    const url = new URL(value);
    const params = url.searchParams;
    if (url.origin !== config.origin || url.username || url.password || url.port || value.includes('#') || url.pathname !== '/cmmn/fileView' ||
        [...params.keys()].length !== 3 || ['path', 'physical', 'contentType'].some(key => params.getAll(key).length !== 1) ||
        params.get('path') !== config.path || params.get('contentType') !== 'image' ||
        !/^\d{1,20}\.(?:png|jpe?g|webp)$/i.test(params.get('physical') ?? '')) {
        throw new Error('Invalid meal image URL');
    }
    return url;
}

function imageType(bytes: Uint8Array): string {
    if (bytes.length >= 24 && Buffer.from(bytes.subarray(0, 8)).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
        Buffer.from(bytes.subarray(12, 16)).toString('ascii') === 'IHDR') return 'image/png';
    if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (bytes.length >= 16 && Buffer.from(bytes.subarray(0, 4)).toString('ascii') === 'RIFF' &&
        Buffer.from(bytes.subarray(8, 12)).toString('ascii') === 'WEBP' &&
        ['VP8 ', 'VP8L', 'VP8X'].includes(Buffer.from(bytes.subarray(12, 16)).toString('ascii'))) return 'image/webp';
    throw new Error('Unsupported meal image');
}

export async function fetchMealImage(source: MealImageSource, value: string, fetcher: typeof fetch = fetch): Promise<Response> {
    const url = mealImageUrl(source, value);
    const response = await fetcher(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000), headers: { Referer: `${url.origin}/` } });
    if (!response.ok || !response.body) {
        await response.body?.cancel();
        throw new Error('Meal image unavailable');
    }
    if (Number(response.headers.get('content-length')) > MAX_MEAL_IMAGE_BYTES) {
        await response.body.cancel();
        throw new Error('Meal image too large');
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
        while (true) {
            const { done, value: chunk } = await reader.read();
            if (done) break;
            length += chunk.byteLength;
            if (length > MAX_MEAL_IMAGE_BYTES) throw new Error('Meal image too large');
            chunks.push(chunk);
        }
    } catch (error) {
        await reader.cancel();
        throw error;
    }
    const bytes = Buffer.concat(chunks);
    return new Response(bytes, { headers: {
        'Content-Type': imageType(bytes),
        'Content-Length': String(bytes.length),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=300, s-maxage=300, stale-while-revalidate=60',
    } });
}
