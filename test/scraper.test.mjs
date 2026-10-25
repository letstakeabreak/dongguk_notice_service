import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import * as cheerio from 'cheerio';
import * as security from '../src/lib/RequestSecurity.ts';
import { sanitizeNoticeHtml } from '../src/lib/NoticeHtml.ts';

const require = createRequire(import.meta.url);
function loadSource(file, dependencies) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    const module = { exports: {} };
    vm.runInNewContext(js, { module, exports: module.exports, URL, console: { error() {}, warn() {}, info() {} }, require(name) {
        return Object.hasOwn(dependencies, name) ? dependencies[name] : require(name);
    } }, { filename: file });
    return module.exports;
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
    const listResponse = await list.GET();
    const detailResponse = await detail.GET(new Request(notice.link), { params: Promise.resolve({ id: notice.id }) });
    assert.equal(listResponse.status, 502);
    assert.equal((await listResponse.json()).success, false);
    assert.equal(detailResponse.status, 502);
    assert.equal((await detailResponse.json()).success, false);
});

test('missing board or detail markup fails while an actual empty board remains a valid empty result', async () => {
    const missing = scraperWith(async () => ({ data: '<html><h1>Temporary error</h1></html>' }));
    await assert.rejects(new missing.NoticeScraper().fetchGeneralNotices());
    await assert.rejects(new missing.NoticeScraper().fetchNoticeDetail(notice));
    const empty = scraperWith(async () => ({ data: '<div class="board_list"><ul></ul></div>' }));
    assert.equal((await new empty.NoticeScraper().fetchGeneralNotices()).length, 0);
});

test('list enrichment fetches the latest detail once and retains its content', async () => {
    let requests = 0;
    class NoticeScraper {
        async fetchGeneralNotices() { return [notice]; }
        async fetchNoticeDetail() { requests++; return { content: '<p>공지 본문</p>', attachments: [] }; }
    }
    const route = loadSource('src/app/api/scrape/route.ts', { 'next/server': next, '@/lib/NoticeScraper': { NoticeScraper } });
    const response = await route.GET();
    assert.equal(requests, 1);
    assert.equal((await response.json()).latestNotice.content, '<p>공지 본문</p>');
});
