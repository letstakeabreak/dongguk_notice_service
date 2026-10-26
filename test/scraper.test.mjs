import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import * as cheerio from 'cheerio';
import * as security from '../src/lib/RequestSecurity.ts';
import { sanitizeNoticeHtml } from '../src/lib/NoticeHtml.ts';
import * as categories from '../src/lib/notice-categories.ts';

const require = createRequire(import.meta.url);
function loadSource(file, dependencies) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    const compiled = { exports: {} };
    vm.runInNewContext(js, { module: compiled, exports: compiled.exports, URL, console: { error() {}, warn() {}, info() {} }, require(name) {
        if (name === './notice-categories' || name === '@/lib/notice-categories') return categories;
        return Object.hasOwn(dependencies, name) ? dependencies[name] : require(name);
    } }, { filename: file });
    return compiled.exports;
}
const next = { NextResponse: { json: (body, options) => Response.json(body, options) } };
function scraperWith(get) {
    return loadSource('src/lib/NoticeScraper.ts', { axios: { get }, cheerio, './NoticeHtml': { sanitizeNoticeHtml }, './RequestSecurity': security });
}
const notice = { id: '26763359', title: '학위수여식 안내', date: '2026.02.09.', category: 'GENERALNOTICES', link: 'https://www.dongguk.edu/article/GENERALNOTICES/detail/26763359' };

test('real university attachment markup with a comma in the filename yields one usable download URL', async () => {
    const name = '2026년 봄 단과대학(원) 개별 학위수여식, 학위복 대여 일정 및 장소(20260209).xlsx';
    const script = `downGO('${name}','/files/article/GENERALNOTICES/26763359/','49388EE0962F4EA68FE2791CF0F82554.xlsx')`;
    const html = `<div class="view_files"><a href="javascript:${script};">${name}</a></div><div class="view_cont"><p>학위수여식 일정과 장소를 안내합니다.</p><a href="javascript:${script};">${name}</a><a href="https://attacker.test/fileDown.do">외부 파일</a></div>`;
    const { NoticeScraper } = scraperWith(async () => ({ data: html }));
    const detail = await new NoticeScraper().fetchNoticeDetail(notice);
    assert.equal(detail.attachments.length, 1);
    assert.equal(detail.attachments[0].name, name);
    assert.equal(new URL(detail.attachments[0].url).searchParams.get('filename'), name);
    assert.equal(new URL(detail.attachments[0].url).searchParams.get('filerealname'), '49388EE0962F4EA68FE2791CF0F82554.xlsx');
});

test('upstream failure produces failing list and detail responses instead of successful empty content', async () => {
    const scraper = scraperWith(async () => { throw new Error('Upstream unavailable'); });
    await assert.rejects(new scraper.NoticeScraper().fetchGeneralNotices(), /Failed to fetch notice page/);
    await assert.rejects(new scraper.NoticeScraper().fetchNoticeDetail(notice), /Failed to fetch notice detail/);
    const list = loadSource('src/app/api/scrape/route.ts', { 'next/server': next, '@/lib/NoticeScraper': scraper });
    const detail = loadSource('src/app/api/scrape/[id]/route.ts', { 'next/server': next, '@/lib/NoticeScraper': scraper });
    const listResponse = await list.GET(new Request('https://app.test/api/scrape'));
    const detailResponse = await detail.GET(new Request(notice.link), { params: Promise.resolve({ id: notice.id }) });
    assert.equal(listResponse.status, 502);
    assert.equal(listResponse.headers.get('cache-control'), 'no-store');
    assert.equal((await listResponse.json()).success, false);
    assert.equal(detailResponse.status, 502);
    assert.equal(detailResponse.headers.get('cache-control'), 'no-store');
    assert.equal((await detailResponse.json()).success, false);
});

test('missing board or detail markup fails while an actual empty board remains a valid empty result', async () => {
    const missing = scraperWith(async () => ({ data: '<html><h1>Temporary error</h1></html>' }));
    await assert.rejects(new missing.NoticeScraper().fetchGeneralNotices());
    await assert.rejects(new missing.NoticeScraper().fetchNoticeDetail(notice));
    const empty = scraperWith(async () => ({ data: '<div class="board_list"><ul></ul></div>' }));
    assert.equal((await new empty.NoticeScraper().fetchGeneralNotices()).length, 0);
});

test('list responds with summaries without waiting for any notice detail and allows short shared caching', async () => {
    let requests = 0;
    class NoticeScraper {
        async fetchNotices(category, limit) { assert.equal(category, 'general'); assert.equal(limit, 120); return [notice]; }
        async fetchNoticeDetail() { requests++; throw new Error('List must not request detail'); }
    }
    const route = loadSource('src/app/api/scrape/route.ts', { 'next/server': next, '@/lib/NoticeScraper': { NoticeScraper } });
    const response = await route.GET(new Request('https://app.test/api/scrape'));
    const payload = await response.json();
    assert.equal(requests, 0);
    assert.equal(payload.latestNotice, null);
    assert.equal(payload.count, 1);
    assert.deepEqual(payload.data, [notice]);
    assert.equal(response.headers.get('cache-control'), 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
});

test('selected notice detail retains content and attachments with a five-minute shared cache', async () => {
    class NoticeScraper {
        async fetchNoticeDetail() { return { content: '<p>공지 본문</p>', attachments: [{ name: '안내.pdf', url: 'https://www.dongguk.edu/cmmn/fileDown.do?file=fixture' }] }; }
    }
    const route = loadSource('src/app/api/scrape/[id]/route.ts', { 'next/server': next, '@/lib/NoticeScraper': { NoticeScraper } });
    const response = await route.GET(new Request(notice.link), { params: Promise.resolve({ id: notice.id }) });
    const payload = await response.json();
    assert.equal(payload.data.content, '<p>공지 본문</p>');
    assert.equal(payload.data.attachments[0].name, '안내.pdf');
    assert.equal(response.headers.get('cache-control'), 'public, max-age=0, s-maxage=300');
});

const board = (ids) => `<div class="board_list"><ul>${ids.map(id => `<li><a onclick="goDetail('${id}')"><p class="tit">공지 ${id}</p><div class="info"><span>2026.10.25.</span></div></a></li>`).join('')}</ul></div>`;

test('list attachment indicators require an explicit official marker and never fetch details', async () => {
    const fixtures = JSON.parse(readFileSync(new URL('../rust-api/tests/fixtures/attachment-markers.json', import.meta.url), 'utf8'));
    for (const fixture of fixtures) {
        const urls = [];
        const { NoticeScraper } = scraperWith(async url => {
            urls.push(url);
            assert.match(new URL(url).pathname, /\/list$/);
            return { data: fixture.html };
        });
        const rows = await new NoticeScraper().fetchNotices(fixture.key, 4);
        assert.equal(rows.length, 4);
        assert.equal(urls.length, 1, 'the list request is sufficient; no per-notice requests');
        for (const id of fixture.positiveIds) assert.equal(rows.find(row => row.id === id)?.hasAttachment, true);
        for (const id of fixture.unknownIds) assert.equal(Object.hasOwn(rows.find(row => row.id === id), 'hasAttachment'), false, 'unmarked rows remain unknown');
    }
});

test('parallel list pages preserve board order, pinned deduplication and the requested limit', async () => {
    const fixtures = [[99, 12, 11], [99, 10, 9], [99, 8, 7], [99, 6, 5], [99, 4, 3], [99, 2, 1]];
    let active = 0;
    let maximum = 0;
    const { NoticeScraper } = scraperWith(async (url) => {
        const page = Number(new URL(url).searchParams.get('pageIndex'));
        active++;
        maximum = Math.max(maximum, active);
        await new Promise(resolve => setTimeout(resolve, (7 - page) * 2));
        active--;
        return { data: board(fixtures[page - 1] ?? []) };
    });
    const notices = await new NoticeScraper().fetchGeneralNotices(12);
    assert.deepEqual(Array.from(notices, item => item.id), ['99', '12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2']);
    assert.equal(maximum, 3);
});

test('prefetched pages after a completed list do not turn a valid result into an upstream failure', async () => {
    const { NoticeScraper } = scraperWith(async (url) => {
        const page = Number(new URL(url).searchParams.get('pageIndex'));
        if (page > 2) throw new Error('Unused prefetched page unavailable');
        return { data: board(page === 1 ? [99, 10, 9] : [8, 7, 6, 5, 4, 3, 2]) };
    });
    assert.equal((await new NoticeScraper().fetchGeneralNotices(10)).length, 10);
    const broken = scraperWith(async (url) => {
        const page = Number(new URL(url).searchParams.get('pageIndex'));
        if (page === 2) throw new Error('Required page unavailable');
        return { data: board([99, 10, 9]) };
    });
    await assert.rejects(new broken.NoticeScraper().fetchGeneralNotices(10), /Failed to fetch notice page 2/);
});

test('all ten captured official boards preserve category, source host and one-board requests', async () => {
    const cases = JSON.parse(readFileSync(new URL('../rust-api/tests/fixtures/categories.json', import.meta.url), 'utf8'));
    assert.equal(cases.length, 10);
    for (const fixture of cases) {
        const category = categories.getNoticeCategory(fixture.key);
        const requested = [];
        const { NoticeScraper } = scraperWith(async url => {
            requested.push(url);
            assert.equal(new URL(url).origin, category.origin);
            assert.equal(new URL(url).pathname, `/article/${category.board}/list`);
            return { data: fixture.html };
        });
        const rows = await new NoticeScraper().fetchNotices(category.key, 20);
        assert.ok(rows.length > 0, category.key);
        assert.ok(requested.length <= 4, 'pinned-only next page stops collection without cross-board fanout');
        for (const row of rows) {
            assert.equal(row.category, category.board);
            assert.equal(row.link, `${category.origin}/article/${category.board}/detail/${row.id}`);
        }
        if (category.key === 'bid') {
            assert.equal(rows.length, 14);
            assert.equal(rows[0].id, '215505');
            const normal = rows.find(row => row.id === '216037');
            assert.match(normal.title, /파우치 실링기/);
            assert.equal(normal.date, '2026.10.21.');
        }
    }
});

test('category selection reaches list and detail without accepting arbitrary or repeated categories', async () => {
    let calls = 0;
    class NoticeScraper {
        async fetchNotices(category, limit) { calls++; assert.equal(category, 'academic'); assert.equal(limit, 120); return [{ ...notice, category: 'HAKSANOTICE' }]; }
        async fetchNoticeDetail(selected) { calls++; assert.equal(selected.category, 'bid'); assert.equal(selected.link, 'https://gm.dongguk.edu/article/bid/detail/216037'); return { content: '<p>입찰 안내</p>', attachments: [] }; }
    }
    const dependencies = { 'next/server': next, '@/lib/NoticeScraper': { NoticeScraper } };
    const list = loadSource('src/app/api/scrape/route.ts', dependencies);
    const detail = loadSource('src/app/api/scrape/[id]/route.ts', dependencies);
    assert.equal((await list.GET(new Request('https://app.test/api/scrape?category=academic'))).status, 200);
    const response = await detail.GET(new Request('https://app.test/api/scrape/216037?category=bid'), { params: Promise.resolve({ id: '216037' }) });
    assert.equal((await response.json()).data.category, 'bid');
    for (const query of ['category=all', 'category=', 'category=GENERALNOTICES', 'category=general&category=bid', 'category=https://attacker.test']) {
        for (const response of [await list.GET(new Request(`https://app.test/api/scrape?${query}`)), await detail.GET(new Request(`https://app.test/api/scrape/216037?${query}`), { params: Promise.resolve({ id: '216037' }) })]) {
            assert.equal(response.status, 400);
            assert.equal(response.headers.get('cache-control'), 'no-store');
        }
    }
    assert.equal(calls, 2);
});

test('bid detail resolves real relative attachments against the verified bid host', async () => {
    const html = readFileSync(new URL('fixtures/bid-detail.html', import.meta.url), 'utf8');
    const selected = { ...notice, id: '216037', category: 'bid', link: 'https://gm.dongguk.edu/article/bid/detail/216037' };
    const { NoticeScraper } = scraperWith(async url => { assert.equal(url, selected.link); return { data: html }; });
    const scraper = new NoticeScraper();
    const detail = await scraper.fetchNoticeDetail(selected);
    assert.match(detail.content, /견적|실링기/);
    assert.equal(detail.attachments.length, 3);
    for (const attachment of detail.attachments) {
        const url = new URL(attachment.url);
        assert.equal(url.origin, 'https://gm.dongguk.edu');
        assert.equal(url.searchParams.get('filepath'), '/gm/files/article/bid/216037/');
    }
    await assert.rejects(scraper.fetchNoticeDetail({ ...selected, link: 'https://gm.dongguk.edu/article/other/detail/216037' }));
    await assert.rejects(scraper.fetchNoticeDetail({ ...selected, category: 'attacker' }));
});

test('Node and Rust category allowlists remain identical', () => {
    const source = readFileSync(new URL('../rust-api/src/lib.rs', import.meta.url), 'utf8');
    const rust = [...source.matchAll(/NoticeCategory\s*\{\s*key:\s*"([^"]+)",\s*board:\s*"([^"]+)",\s*origin:\s*(ORIGIN|"[^"]+")\s*,?\s*\}/g)].map(([, key, board, origin]) => ({ key, board, origin: origin === 'ORIGIN' ? 'https://www.dongguk.edu' : JSON.parse(origin) }));
    assert.deepEqual(rust, categories.NOTICE_CATEGORIES.map(({ key, board, origin }) => ({ key, board, origin })));
});
