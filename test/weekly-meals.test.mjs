import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import * as cheerio from 'cheerio';
import { validMealDate } from '../src/lib/MealScraper.ts';
import * as media from '../src/lib/MealMedia.ts';
import * as security from '../src/lib/RequestSecurity.ts';

const require = createRequire(import.meta.url);
const fixture = name => readFileSync(new URL(`./fixtures/meals/weekly/${name}.html`, import.meta.url), 'utf8');
const cases = {
    namsan: { origin: 'https://dorm.dongguk.edu', board: 'food', latest: '216072', previous: '215826' },
    dflex: { origin: 'https://www.dongguk.edu', board: 'FOODDFLEX', latest: '26766712', previous: '26766627' },
};
const normalized = value => JSON.parse(JSON.stringify(value));

function readerWith(get) {
    const source = readFileSync(new URL('../src/lib/WeeklyMealSource.ts', import.meta.url), 'utf8');
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    const compiled = { exports: {} };
    const dependencies = { axios: { get }, cheerio, './MealScraper': { validMealDate }, './MealMedia': media, './RequestSecurity': security };
    vm.runInNewContext(js, { module: compiled, exports: compiled.exports, URL, TextDecoder, Uint8Array, require(name) { return Object.hasOwn(dependencies, name) ? dependencies[name] : require(name); } });
    return compiled.exports.fetchWeeklyMealDocument;
}

function fixtureReader(provider, transform = (html) => html) {
    const config = cases[provider];
    const calls = [];
    const fetchDocument = readerWith(async (url, options) => {
        calls.push(url);
        assert.equal(options.maxRedirects, 0);
        assert.equal(options.timeout, 10_000);
        assert.equal(options.maxContentLength, 2 * 1024 * 1024);
        assert.equal(options.responseType, 'arraybuffer');
        const parsed = new URL(url);
        assert.equal(parsed.origin, config.origin);
        const file = parsed.pathname.endsWith('/list') ? 'list' : parsed.pathname.endsWith(`/${config.latest}`) ? 'latest' : parsed.pathname.endsWith(`/${config.previous}`) ? 'previous' : null;
        assert.ok(file, 'only a selected official document is fetched');
        return { data: Buffer.from(transform(fixture(`${provider}-${file}`), file)) };
    });
    return { calls, fetchDocument };
}

test('Namsan skips pinned non-menu notices and normalizes the current revised PDF URL', async () => {
    const { calls, fetchDocument } = fixtureReader('namsan');
    const document = normalized(await fetchDocument('namsan', '2026-10-26'));
    assert.deepEqual(document.week, { start: '2026-10-26', end: '2026-10-30' });
    assert.equal(document.publishedDate, '2026-10-22');
    assert.equal(document.sourceUrl, 'https://dorm.dongguk.edu/article/food/detail/216072');
    assert.equal(document.images.length, 1);
    assert.equal(document.images[0].alt, document.title, 'a numeric upstream alt becomes the real menu title');
    assert.equal(document.attachments.length, 1);
    assert.equal(document.attachments[0].name, '261026 주간메뉴표(수정).pdf');
    assert.equal(new URL(document.attachments[0].url).searchParams.get('filerealname'), '74DD50D6D21540D7BF6CF840CB1C9935.pdf');
    assert.deepEqual(calls, ['https://dorm.dongguk.edu/article/food/list', document.sourceUrl]);
});

test('D-Flex preserves its real five-day period, image and PDF without deriving daily dishes', async () => {
    const { calls, fetchDocument } = fixtureReader('dflex');
    const document = normalized(await fetchDocument('dflex', '2026-10-30'));
    assert.deepEqual(document.week, { start: '2026-10-26', end: '2026-10-30' });
    assert.equal(document.publishedDate, '2026-10-23');
    assert.equal(document.sourceUrl, 'https://www.dongguk.edu/article/FOODDFLEX/detail/26766712');
    assert.equal(document.images.length, 1);
    assert.equal(new URL(document.images[0].url).searchParams.get('physical'), '1792713433231.png');
    assert.equal(document.attachments.length, 1);
    assert.match(document.attachments[0].name, /2026\.10\.26.*2026\.10\.30.*\.pdf$/);
    assert.equal(Object.hasOwn(document, 'items'), false);
    assert.equal(calls.length, 2, 'one list and one detail; images and other details are not fetched');
});

test('both providers choose a matching previous week and retain the latest explicit period for out-of-range dates', async () => {
    for (const provider of Object.keys(cases)) {
        const { calls, fetchDocument } = fixtureReader(provider);
        const previous = await fetchDocument(provider, '2026-10-20');
        assert.equal(previous.sourceUrl, `${cases[provider].origin}/article/${cases[provider].board}/detail/${cases[provider].previous}`);
        assert.equal(previous.week.start, '2026-10-19');
        assert.equal(previous.week.end, '2026-10-23');
        const future = await fetchDocument(provider, '2026-11-02');
        const weekend = await fetchDocument(provider, '2026-10-31');
        for (const document of [future, weekend]) {
            assert.equal(document.week.start, '2026-10-26');
            assert.equal(document.week.end, '2026-10-30');
            assert.equal(Object.hasOwn(document, 'closed'), false, 'out-of-range is not inferred closure');
        }
        assert.equal(calls.length, 6);
    }
});

test('invalid dates, providers and missing or invalid period markup fail before any detail request', async () => {
    let calls = 0;
    const fetchDocument = readerWith(async () => { calls++; return { data: Buffer.from('<div class="board_list"><ul><li>휴무</li></ul></div>') }; });
    await assert.rejects(fetchDocument('other', '2026-10-26'), /Invalid weekly meal request/);
    await assert.rejects(fetchDocument('dflex', '2026-02-30'), /Invalid weekly meal request/);
    assert.equal(calls, 0);
    await assert.rejects(fetchDocument('dflex', '2026-10-26'), /period unavailable/);
    assert.equal(calls, 1);
    const invalid = fixtureReader('dflex', (html, file) => file === 'list' ? html.replaceAll('2026.10.', '2026.13.').replaceAll('2026.09.', '2026.13.').replaceAll('2026.08.', '2026.13.') : html);
    await assert.rejects(invalid.fetchDocument('dflex', '2026-10-26'), /period unavailable/);
    assert.equal(invalid.calls.length, 1);
});

test('a detail with the wrong id, changed title or invalid publication date is rejected', async () => {
    for (const mutate of [
        html => html.replace('value="26766712"', 'value="999"'),
        html => html.replace('D-Flex 식당 주간식단표', 'D-Flex 식당 변경 주간식단표'),
        html => html.replace('등록일 2026.10.23.', '등록일 2026.02.30.'),
    ]) {
        const { fetchDocument } = fixtureReader('dflex', (html, file) => file === 'latest' ? mutate(html) : html);
        await assert.rejects(fetchDocument('dflex', '2026-10-26'), /mismatch|publication date/);
    }
});

test('foreign images and wrong-post PDF files cannot become render or download targets', async () => {
    const badImage = fixtureReader('dflex', (html, file) => file === 'latest' ? html.replace('/cmmn/fileView?', 'https://attacker.test/cmmn/fileView?') : html);
    await assert.rejects(badImage.fetchDocument('dflex', '2026-10-26'), /image unavailable/);
    const wrongDirectory = fixtureReader('dflex', (html, file) => file === 'latest' ? html.replace('/files/article/FOODDFLEX/26766712/', '/files/article/GENERALNOTICES/26766712/') : html);
    const document = await wrongDirectory.fetchDocument('dflex', '2026-10-26');
    assert.equal(document.images.length, 1);
    assert.equal(document.attachments.length, 0);
});

test('explicit weekly dates remain valid across a year boundary', async () => {
    const { fetchDocument } = fixtureReader('dflex', (html, file) => ['list', 'latest'].includes(file) ? html.replaceAll('2026.10.26. ~ 2026.10.30.', '2026.12.28. ~ 2027.01.03.') : html);
    assert.deepEqual(normalized((await fetchDocument('dflex', '2027-01-01')).week), { start: '2026-12-28', end: '2027-01-03' });
});

test('upstream errors, invalid UTF-8 and oversized HTML do not become empty successful menus', async () => {
    for (const get of [
        async () => { throw new Error('Source unavailable'); },
        async () => ({ data: Buffer.from([0xff]) }),
        async () => ({ data: Buffer.alloc(2 * 1024 * 1024 + 1) }),
    ]) await assert.rejects(readerWith(get)('dflex', '2026-10-26'));
});
