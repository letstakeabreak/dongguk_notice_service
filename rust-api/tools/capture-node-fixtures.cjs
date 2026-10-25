// Capture the current Node scraper's bounded public HTTP reads for Rust parity tests.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '../..');
const projectRequire = createRequire(path.join(root, 'package.json'));
const ts = projectRequire('typescript');
const axios = projectRequire('axios');
const cheerio = projectRequire('cheerio');
const output = path.resolve(__dirname, '../tests/fixtures');
fs.mkdirSync(output, { recursive: true });
const requests = [];
const get = async (url, options) => {
    const response = await axios.get(url, options);
    const page = Number(new URL(url).searchParams.get('pageIndex'));
    const $ = cheerio.load(response.data);
    const title = $('<title>').text($('title').text()).toString();
    fs.writeFileSync(path.join(output, `page-${page}.html`), `<!doctype html><meta charset="utf-8">${title}${$('.board_list').toString()}`);
    requests.push({ page, url, htmlBytes: Buffer.byteLength(response.data) });
    return response;
};
function load(file) {
    const source = fs.readFileSync(file, 'utf8');
    const module = { exports: {} };
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    vm.runInNewContext(js, { module, exports: module.exports, URL, Buffer, console, require(name) {
        if (name === 'axios') return { get };
        return name.startsWith('.') ? load(path.resolve(path.dirname(file), `${name}.ts`)) : projectRequire(name);
    } }, { filename: file });
    return module.exports;
}
(async () => {
    const source = path.join(root, 'src/lib/NoticeScraper.ts');
    const { NoticeScraper } = load(source);
    const started = Date.now();
    const notices = await new NoticeScraper().fetchGeneralNotices(120);
    fs.writeFileSync(path.join(output, 'expected-notices.json'), JSON.stringify(notices, null, 2) + '\n');
    fs.writeFileSync(path.join(output, 'capture.json'), JSON.stringify({ checkedAt: new Date().toISOString(), source: 'Current Node NoticeScraper.fetchGeneralNotices(120), real fixed university HTTPS pages', sourceSha256: crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex'), count: notices.length, elapsedMs: Date.now() - started, requests: requests.sort((a, b) => a.page - b.page) }, null, 2) + '\n');
    console.log(JSON.stringify({ count: notices.length, pages: requests.length, elapsedMs: Date.now() - started }));
})().catch(error => { console.error(error); process.exitCode = 1; });
