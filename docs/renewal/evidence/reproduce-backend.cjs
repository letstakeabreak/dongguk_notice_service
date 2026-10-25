// Baseline characterization asserts known issues. Exit 0 means issues reproduced,
// not expected behavior validation. No actual network requests or push deliveries.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '../../..');
const sourceFilesSha256 = {};
const ts = require(path.join(root, 'node_modules/typescript'));

// Runs unchanged repository sources with every external dependency explicitly stubbed.
// No Node require, network API, credentials or actual push transport enters the VM.
function load(file, dependencies, env = {}) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  sourceFilesSha256[file] = createHash('sha256').update(source).digest('hex');
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    fileName: file,
  }).outputText;
  const module = { exports: {} };
  const messages = [];
  vm.runInNewContext(js, {
    module,
    exports: module.exports,
    require(name) {
      if (!Object.hasOwn(dependencies, name)) throw new Error(`Unstubbed import: ${name}`);
      return dependencies[name];
    },
    process: { env },
    console: Object.fromEntries(['log', 'info', 'warn', 'error'].map(level => [level, (...args) => messages.push({ level, message: args.map(String).join(' ') })])),
    URL,
  }, { filename: file });
  return { ...module.exports, messages };
}

const security = { validPushSubscription: () => true, validCronAuthorization: () => true };
const next = { NextResponse: { json: (body, options = {}) => ({ status: options.status || 200, body }) } };
const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/fixture', keys: { p256dh: 'fixture', auth: 'fixture' } };
const notice = id => ({ id: String(id), title: `fixture notice ${id}`, date: '2026.10.25', link: `https://www.dongguk.edu/article/GENERALNOTICES/detail/${id}`, category: 'GENERALNOTICES' });
const request = { headers: { get: () => 'Bearer fixture' } };

function pushFixture(fail = false) {
  const sends = [];
  const transport = {
    setVapidDetails() {},
    async sendNotification(sub, payload) {
      sends.push({ endpoint: sub.endpoint, payload: JSON.parse(payload), failed: fail });
      if (fail) throw Object.assign(new Error('fixture transient failure'), { statusCode: 503 });
    },
  };
  const result = load('src/lib/PushService.ts', { 'web-push': transport, './RequestSecurity': security }, {
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'fixture-public-key', VAPID_PRIVATE_KEY: 'fixture-private-key',
  });
  return { ...result, sends };
}

function notifyFixture(sequences, push) {
  let call = 0;
  class Scraper { async fetchGeneralNotices() { return sequences[Math.min(call++, sequences.length - 1)]; } }
  return load('src/app/api/notify/route.ts', {
    'next/server': next,
    '@/lib/PushService': push,
    '@/lib/NoticeScraper': { NoticeScraper: Scraper },
    '@/lib/RequestSecurity': security,
  });
}

(async () => {
  const results = [];
  {
    const push = pushFixture();
    push.PushService.getInstance().addSubscription(subscription);
    const route = notifyFixture([[notice(100)], [notice(103), notice(102), notice(101), notice(100)]], push);
    await route.GET(request);
    const response = await route.GET(request);
    assert.equal(push.sends.length, 1);
    assert.equal(push.sends[0].payload.url, '/?notice=103');
    results.push({ scenario: 'multiple new notices', fixture: '100 -> 103,102,101,100', status: response.status, sentIds: [103], missingIds: [102, 101], observed: true });
  }
  {
    const push = pushFixture();
    push.PushService.getInstance().addSubscription(subscription);
    const route = notifyFixture([[notice(999), notice(100)], [notice(999), notice(101), notice(100)]], push);
    await route.GET(request);
    const response = await route.GET(request);
    assert.equal(push.sends.length, 0);
    assert.equal(response.body.message, 'No new notices');
    results.push({ scenario: 'unchanged first item masks a later new notice', fixture: '999,100 -> 999,101,100', status: response.status, message: response.body.message, sends: push.sends.length, observed: true });
  }
  {
    const push = pushFixture(true);
    push.PushService.getInstance().addSubscription(subscription);
    const route = notifyFixture([[notice(100)], [notice(101)], [notice(101)]], push);
    await route.GET(request);
    const response = await route.GET(request);
    const nextResponse = await route.GET(request);
    assert.equal(response.body.message, 'New notice detected and notifications sent');
    assert.equal(push.sends.length, 1);
    assert.equal(push.sends[0].failed, true);
    assert.equal(nextResponse.body.message, 'No new notices');
    results.push({ scenario: 'transient push failure still claims success and suppresses retry', status: response.status, message: response.body.message, attempts: push.sends.length, nextCheck: nextResponse.body, observed: true });
  }
  {
    const first = pushFixture();
    first.PushService.getInstance().addSubscription(subscription);
    const fresh = pushFixture();
    assert.equal(first.PushService.getInstance().getSubscriptions().length, 1);
    assert.equal(fresh.PushService.getInstance().getSubscriptions().length, 0);
    results.push({ scenario: 'fresh module loses subscription state', before: 1, freshModule: 0, observed: true, limit: 'isolated module recreation, not a Vercel instance experiment' });
  }
  {
    const requests = [];
    const scraper = load('src/lib/NoticeScraper.ts', {
      axios: { async get(url) { requests.push(url); throw new Error('fixture upstream unavailable'); } },
      cheerio: { load() { throw new Error('Parser must not be reached for failed HTTP'); } },
      './NoticeHtml': { sanitizeNoticeHtml: html => html },
    });
    const route = load('src/app/api/scrape/route.ts', { 'next/server': next, '@/lib/NoticeScraper': scraper });
    const response = await route.GET();
    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.count, 0);
    const detail = load('src/app/api/scrape/[id]/route.ts', { 'next/server': next, '@/lib/NoticeScraper': scraper });
    const detailResponse = await detail.GET({}, { params: { id: '100' } });
    assert.equal(detailResponse.status, 200);
    assert.equal(detailResponse.body.success, true);
    assert.equal(detailResponse.body.data.content, '상세 내용을 가져오는 중에 오류가 발생했습니다.');
    results.push({ scenario: 'upstream failure is returned as successful empty list and detail', list: response, detail: detailResponse, mockRequests: requests.length, observed: true });
  }
  const output = {
    date: '2026-10-25', sourceCommit: '07acfa15ee0eae10fcd6b7a0a435b090b8949c04',
    sourceFilesSha256,
    evidenceLevel: 'unchanged source execution with injected HTTP, parser, security and push mocks',
    characterization: 'exit 0 means known issues reproduced, not expected behavior validation',
    externalNetworkRequests: 0, actualPushDeliveries: 0, results,
  };
  fs.writeFileSync(path.join(__dirname, 'backend-observations.json'), JSON.stringify(output, null, 2) + '\n');
  console.log(JSON.stringify(output, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
