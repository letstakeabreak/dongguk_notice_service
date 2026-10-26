import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { parseNamsanVision } from '../src/lib/MealVision.ts';

const week = { start: '2026-10-26', end: '2026-10-30' };
const centers = [220, 391, 566, 747, 922];
const box = (left, top, right, bottom) => ({ vertices: [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }] });

// Synthetic Google-shaped geometry tests a known layout and rejection boundaries.
// It does not represent a Google response or demonstrate real OCR accuracy.
function syntheticAnnotation() {
    const words = [];
    function add(text, x, y) {
        const width = [...text].reduce((sum, char) => sum + (/[\uac00-\ud7a3]/.test(char) ? 8 : 5), 0);
        let left = x - width / 2;
        const symbols = [];
        for (const char of text) {
            const advance = /[\uac00-\ud7a3]/.test(char) ? 8 : 5;
            if (char === ' ') {
                symbols[symbols.length - 1].property = { detectedBreak: { type: 'SPACE' } };
            } else symbols.push({ text: char, confidence: 0.99, boundingBox: box(left, y - 5, left + advance, y + 5) });
            left += advance;
        }
        words.push({ symbols, confidence: 0.99, boundingBox: box(x - width / 2, y - 5, x + width / 2, y + 5) });
    }
    add('동국대 남산학사 주간메뉴표', 508, 50);
    centers.forEach((x, index) => {
        add(`10월 ${26 + index}일`, x, 111);
        add(['월요일', '화요일', '수요일', '목요일', '금요일'][index], x, 133);
        ['토스트', '쌀밥', '계란찜', '배추김치'].forEach((value, item) => add(value, x, [162, 190, 210, 230][item]));
        if (index === 3) {
            add('순살감자탕', x, 314);
            add('&수제비사리', x, 333);
        } else if (index === 4) add('하이라이스', x, 323);
        else {
            add(`메인A${index}`, x, 294);
            add(`메인B${index}`, x, 350);
        }
        ['쌀밥', '배추김치', '김'].forEach((value, item) => add(value, x, [402, 424, 447][item]));
        ['덮밥', '미역국', '쌀밥', '깍두기'].forEach((value, item) => add(value, x, [493, 524, 546, 568][item]));
    });
    [['조식', 190], ['(8:20', 208], ['~9:30)', 225], ['중식', 350], ['(11:30', 367], ['~14:00)', 384], ['석식', 500], ['(17:00', 518], ['~19:00)', 536], ['Last Order', 568], ['18:30', 585]].forEach(([value, y]) => add(value, 40, y));
    [['천원의', 190], ['아침밥', 208], ['(1,000원)', 226], ['일반식A', 286], ['(6,500원)', 305], ['일반식B', 340], ['(6,500원)', 360], ['공통', 424], ['일반식', 530], ['(6,500원)', 548]].forEach(([value, y]) => add(value, 104, y));
    return { fullTextAnnotation: { pages: [{ width: 1017, height: 737, confidence: 0.98, blocks: [{ paragraphs: [{ words }] }] }] } };
}
const allWords = annotation => annotation.fullTextAnnotation.pages[0].blocks[0].paragraphs[0].words;
const wordText = word => word.symbols.map(symbol => symbol.text).join('');

test('synthetic known layout assigns five dates and shared dishes to both lunch corners', () => {
    const days = parseNamsanVision(syntheticAnnotation(), week);
    assert.deepEqual(days.map(day => day.date), ['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30']);
    assert.equal(days.every(day => day.meals.length === 4), true);
    assert.deepEqual(days[0].meals[1].items, ['메인A0', '쌀밥', '배추김치', '김']);
    assert.deepEqual(days[0].meals[2].items, ['메인B0', '쌀밥', '배추김치', '김']);
    assert.deepEqual(days[3].meals[1].items, ['순살감자탕', '&수제비사리', '쌀밥', '배추김치', '김']);
    assert.deepEqual(days[3].meals[1].items, days[3].meals[2].items);
    assert.deepEqual(days[4].meals[1].items, days[4].meals[2].items);
    assert.equal(days[0].meals[0].price, '1,000원');
    assert.deepEqual(days[0].meals[3].hours, ['17:00~19:00', 'Last Order 18:30']);
});

test('wrong week, impossible dates and unsupported page layout are rejected', () => {
    for (const candidate of [{ start: '2026-10-27', end: '2026-10-31' }, { start: '2026-10-26', end: '2026-11-01' }, { start: '2026-02-30', end: '2026-03-06' }]) assert.throws(() => parseNamsanVision(syntheticAnnotation(), candidate));
    assert.throws(() => parseNamsanVision(syntheticAnnotation(), { start: '2026-11-02', end: '2026-11-06' }), /dates mismatch/);
    for (const mutate of [a => { a.fullTextAnnotation.pages.push(a.fullTextAnnotation.pages[0]); }, a => { a.fullTextAnnotation.pages[0].width = 737; }, a => { a.fullTextAnnotation.pages[0].height = 0; }]) {
        const annotation = syntheticAnnotation(); mutate(annotation);
        assert.throws(() => parseNamsanVision(annotation, week));
    }
});

test('missing header, label, price, shared dishes or meal content cannot produce a partial ready week', () => {
    for (const remove of [word => wordText(word) === '월요일', word => wordText(word) === '일반식A', word => wordText(word) === '(6,500원)', word => wordText(word) === '공통', word => wordText(word) === '메인A0', word => wordText(word) === '배추김치']) {
        const annotation = syntheticAnnotation();
        annotation.fullTextAnnotation.pages[0].blocks[0].paragraphs[0].words = allWords(annotation).filter(word => !remove(word));
        assert.throws(() => parseNamsanVision(annotation, week));
    }
});

test('low confidence, absent confidence, invalid coordinates and provider errors are rejected', () => {
    for (const mutate of [a => { a.fullTextAnnotation.pages[0].confidence = 0.5; }, a => { allWords(a)[10].confidence = 0.5; }, a => { delete allWords(a)[10].symbols[0].confidence; }, a => { allWords(a)[10].symbols[0].confidence = 0.6; }, a => { allWords(a)[10].symbols[0].boundingBox.vertices[0].x = NaN; }, a => { a.error = { message: 'provider response must not be logged' }; }]) {
        const annotation = syntheticAnnotation(); mutate(annotation);
        assert.throws(() => parseNamsanVision(annotation, week));
    }
    for (const value of [null, [], {}, { fullTextAnnotation: { pages: [] } }]) assert.throws(() => parseNamsanVision(value, week));
});

function visionHelper(configured = true) {
    const source = readFileSync(new URL('../src/lib/MealVision.ts', import.meta.url), 'utf8');
    const unitModule = { exports: {} };
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    vm.runInNewContext(js, { module: unitModule, exports: unitModule.exports, Buffer, Uint8Array, DataView, TextDecoder, AbortSignal, fetch, process: { env: configured ? { GOOGLE_CLOUD_VISION_API_KEY: 'unit-test-only' } : {} } });
    return unitModule.exports.recognizeNamsanMeals;
}

// Only a header is needed by the mocked transport. No real API receives these bytes.
function syntheticPng() {
    const png = Buffer.alloc(24);
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(png);
    png.write('IHDR', 12);
    png.writeUInt32BE(1017, 16);
    png.writeUInt32BE(737, 20);
    return png;
}
const responseBody = () => ({ responses: [syntheticAnnotation()] });

test('one bounded POST uses the fixed Google endpoint, header credential and Korean document OCR', async () => {
    let calls = 0;
    const days = await visionHelper()(syntheticPng(), week, async (url, options) => {
        calls++;
        assert.equal(url, 'https://vision.googleapis.com/v1/images:annotate');
        assert.equal(options.method, 'POST');
        assert.equal(options.redirect, 'error');
        assert.equal(options.headers['x-goog-api-key'], 'unit-test-only');
        assert.ok(options.signal instanceof AbortSignal);
        const body = JSON.parse(options.body);
        assert.equal(body.requests.length, 1);
        assert.equal(body.requests[0].features[0].type, 'DOCUMENT_TEXT_DETECTION');
        assert.deepEqual(body.requests[0].imageContext.languageHints, ['ko']);
        assert.deepEqual(Buffer.from(body.requests[0].image.content, 'base64'), syntheticPng());
        return Response.json(responseBody());
    });
    assert.equal(calls, 1);
    assert.equal(days.length, 5);
});

test('missing configuration and empty, non-PNG or oversized inputs fail before transport', async () => {
    let calls = 0;
    const transport = async () => { calls++; return Response.json(responseBody()); };
    await assert.rejects(visionHelper(false)(syntheticPng(), week, transport), /not configured/);
    for (const bytes of [new Uint8Array(), Buffer.from('<html>not an image</html>'), new Uint8Array(4 * 1024 * 1024 + 1)]) await assert.rejects(visionHelper()(bytes, week, transport), /image unsupported/);
    assert.equal(calls, 0);
});

test('transport and provider failures are sanitized and never retried', async () => {
    for (const transport of [async () => { throw new Error('private provider error'); }, async () => new Response('private provider error', { status: 403 }), async () => Response.json({ responses: [{ error: { message: 'private provider error' } }] }), async () => new Response('private provider error')]) {
        let calls = 0;
        await assert.rejects(visionHelper()(syntheticPng(), week, async (...args) => { calls++; return transport(...args); }), error => !error.message.includes('private provider error'));
        assert.equal(calls, 1);
    }
});

test('declared and streamed oversized responses are rejected and the stream is cancelled', async () => {
    await assert.rejects(visionHelper()(syntheticPng(), week, async () => new Response('{}', { headers: { 'content-length': String(2 * 1024 * 1024 + 1) } })), /too large/);
    let cancelled = false;
    await assert.rejects(visionHelper()(syntheticPng(), week, async () => new Response(new ReadableStream({
        start(controller) { controller.enqueue(new Uint8Array(2 * 1024 * 1024)); controller.enqueue(new Uint8Array(1)); },
        cancel() { cancelled = true; },
    }))), /response unavailable/);
    assert.equal(cancelled, true);
});

test('a response for another image size cannot be used for the supplied PNG', async () => {
    const body = responseBody();
    body.responses[0].fullTextAnnotation.pages[0].width = 1200;
    await assert.rejects(visionHelper()(syntheticPng(), week, async () => Response.json(body)), /dimensions mismatch/);
});
