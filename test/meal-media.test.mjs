import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { mealImageUrl, fetchMealImage, MAX_MEAL_IMAGE_BYTES } from '../src/lib/MealMedia.ts';

const imageUrl = 'https://dorm.dongguk.edu/cmmn/fileView?path=/ckeditor//food&physical=1792974615108.png&contentType=image';
const dflexUrl = 'https://www.dongguk.edu/cmmn/fileView?path=/ckeditor//FOODDFLEX&physical=1792734688410.png&contentType=image';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jlr8AAAAASUVORK5CYII=', 'base64');

test('meal image URLs bind each provider to the exact official image endpoint and parameters', () => {
    assert.equal(mealImageUrl('namsan', imageUrl).href, imageUrl);
    assert.equal(mealImageUrl('dflex', dflexUrl).href, dflexUrl);
    const invalid = [
        ['dflex', imageUrl], ['namsan', dflexUrl], ['other', imageUrl],
        ['namsan', imageUrl.replace('dorm.dongguk.edu', 'dorm.dongguk.edu.attacker.test')],
        ['namsan', imageUrl.replace('dorm.dongguk.edu', 'user:password@dorm.dongguk.edu')],
        ['namsan', imageUrl.replace('dorm.dongguk.edu', 'dorm.dongguk.edu:443')],
        ['namsan', imageUrl.replace('https:', 'http:')],
        ['namsan', imageUrl.replace('/cmmn/fileView?', '/other?')],
        ['namsan', imageUrl.replace('/ckeditor//food', '/ckeditor//other')],
        ['namsan', imageUrl.replace('1792974615108.png', '../image.png')],
        ['namsan', imageUrl.replace('1792974615108.png', '1792974615108.svg')],
        ['namsan', imageUrl.replace('contentType=image', 'contentType=html')],
        ['namsan', `${imageUrl}&path=/ckeditor//food`],
        ['namsan', `${imageUrl}&redirect=https://attacker.test`],
        ['namsan', `${imageUrl}#`], ['namsan', ` ${imageUrl}`],
    ];
    for (const [source, url] of invalid) assert.throws(() => mealImageUrl(source, url), `${source}: ${url}`);
});

test('PNG bytes are preserved and the nonstandard university MIME is normalized', async () => {
    let calls = 0;
    const response = await fetchMealImage('namsan', imageUrl, async (url, options) => {
        calls++;
        assert.equal(url.href, imageUrl);
        assert.equal(options.redirect, 'manual');
        assert.ok(options.signal instanceof AbortSignal);
        assert.equal(options.headers.Referer, 'https://dorm.dongguk.edu/');
        return new Response(png, { headers: { 'content-type': 'image;charset=UTF-8', 'set-cookie': 'not-forwarded=true' } });
    });
    assert.equal(calls, 1);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
    assert.equal(response.headers.get('content-type'), 'image/png');
    assert.equal(response.headers.get('content-length'), String(png.length));
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.match(response.headers.get('cache-control'), /s-maxage=300/);
    assert.equal(response.headers.has('set-cookie'), false);
});

test('JPEG and WebP signatures determine the image MIME independently of the filename', async () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x00, 0xff, 0xd9]);
    const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.from([12, 0, 0, 0]), Buffer.from('WEBPVP8 ')]);
    for (const [bytes, mime] of [[jpeg, 'image/jpeg'], [webp, 'image/webp']]) {
        const response = await fetchMealImage('dflex', dflexUrl, async () => new Response(bytes));
        assert.equal(response.headers.get('content-type'), mime);
        assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
    }
});

test('HTML, SVG, failed responses and every redirect are rejected without following another host', async () => {
    for (const response of [new Response('<html>Error</html>'), new Response('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), new Response('missing', { status: 404 })]) {
        await assert.rejects(fetchMealImage('namsan', imageUrl, async () => response));
    }
    const requests = [];
    await assert.rejects(fetchMealImage('namsan', imageUrl, async url => {
        requests.push(url.href);
        return new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data/' } });
    }));
    assert.deepEqual(requests, [imageUrl]);
});

test('declared and chunked oversized images fail before a successful response is returned', async () => {
    await assert.rejects(fetchMealImage('namsan', imageUrl, async () => new Response(png, { headers: { 'content-length': String(MAX_MEAL_IMAGE_BYTES + 1) } })), /too large/);
    let cancelled = false;
    await assert.rejects(fetchMealImage('namsan', imageUrl, async () => new Response(new ReadableStream({
        start(controller) { controller.enqueue(png); controller.enqueue(new Uint8Array(MAX_MEAL_IMAGE_BYTES)); },
        cancel() { cancelled = true; },
    }))), /too large/);
    assert.equal(cancelled, true);
});

function routeWith(fetchImage) {
    const source = readFileSync(new URL('../src/app/api/meals/image/route.ts', import.meta.url), 'utf8');
    const module = { exports: {} };
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    vm.runInNewContext(js, { module, exports: module.exports, URL, require(name) {
        if (name === 'next/server') return { NextResponse: { json: (body, options) => Response.json(body, options) } };
        if (name === '@/lib/MealMedia') return { mealImageUrl, fetchMealImage: fetchImage };
        throw new Error(`Unexpected import ${name}`);
    } });
    return module.exports;
}

test('image API forwards a validated provider response with normalized image headers', async () => {
    const route = routeWith(async (source, value) => {
        assert.equal(source, 'dflex');
        assert.equal(value, dflexUrl);
        return fetchMealImage(source, value, async () => new Response(png, { headers: { 'content-type': 'image;charset=UTF-8' } }));
    });
    const response = await route.GET(new Request(`https://app.test/api/meals/image?${new URLSearchParams({ source: 'dflex', url: dflexUrl })}`));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/png');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
});

test('image API rejects ambiguous queries before upstream access and keeps failures uncached', async () => {
    let calls = 0;
    const route = routeWith(async () => { calls++; throw new Error('Fixture timeout'); });
    const valid = new URLSearchParams({ source: 'namsan', url: imageUrl });
    for (const query of ['', `${valid}&source=dflex`, `${valid}&url=${encodeURIComponent(imageUrl)}`, `${valid}&extra=value`, new URLSearchParams({ source: 'other', url: imageUrl }).toString(), new URLSearchParams({ source: 'namsan', url: 'https://attacker.test/' }).toString()]) {
        const response = await route.GET(new Request(`https://app.test/api/meals/image?${query}`));
        assert.equal(response.status, 400);
        assert.equal(response.headers.get('cache-control'), 'no-store');
    }
    assert.equal(calls, 0);
    const response = await route.GET(new Request(`https://app.test/api/meals/image?${valid}`));
    assert.equal(response.status, 502);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(calls, 1);
});
