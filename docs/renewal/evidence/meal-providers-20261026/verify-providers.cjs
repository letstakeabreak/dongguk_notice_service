const { spawnSync } = require('node:child_process');
const { readFileSync, writeFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const base = process.argv[2];
const mode = process.argv[3];
assert.ok(['local', 'staged', 'production'].includes(mode));
const date = '2026-10-26';
const directory = 'docs/renewal/evidence/meal-providers-20261026';
const observations = [];
process.umask(0o077);
function get(label, path, expected = 200) {
  const bodyPath = `/tmp/dongguk-meals-${mode}-${label}.body`;
  const headerPath = `/tmp/dongguk-meals-${mode}-${label}.headers`;
  const flags = ['--silent', '--show-error', '--max-time', '45', '--output', bodyPath, '--dump-header', headerPath, '--write-out', '%{http_code}'];
  const run = mode === 'staged'
    ? spawnSync('npx', ['--yes', 'vercel@65.2.0', 'curl', path, '--deployment', base, '--', ...flags], { encoding: 'utf8', timeout: 55000 })
    : spawnSync('curl', [base + path, ...flags], { encoding: 'utf8', timeout: 55000 });
  assert.equal(run.status, 0, `${label}: request completed`);
  const status = Number(run.stdout.trim());
  assert.equal(status, expected, `${label}: HTTP ${expected}`);
  const body = readFileSync(bodyPath);
  const headers = Object.fromEntries([...readFileSync(headerPath, 'utf8').matchAll(/^(content-type|content-disposition|cache-control|x-content-type-options):\s*(.+)\r?$/gim)].map(match => [match[1].toLowerCase(), match[2].trim()]));
  observations.push({ label, path, status, bytes: body.length, headers, sha256: createHash('sha256').update(body).digest('hex') });
  return { body, headers };
}
assert.match(get('home', '/?view=meals').body.toString(), /notice-app/);
for (const source of ['namsan', 'dflex']) {
  const payload = JSON.parse(get(`${source}-menu`, `/api/meals?source=${source}&date=${date}`).body);
  assert.equal(payload.success, true);
  assert.equal(payload.provider, source);
  assert.equal(payload.date, date);
  assert.equal(payload.isInSourceWeek, true);
  assert.equal(payload.restaurants.length, 1);
  const restaurant = payload.restaurants[0];
  assert.equal(restaurant.id, source);
  const document = restaurant.weeklyMenu;
  assert.deepEqual(document.week, { start: '2026-10-26', end: '2026-10-30' });
  assert.equal(document.images.length, 1);
  assert.ok(document.attachments.length > 0);
  const image = get(`${source}-image`, `/api/meals/image?${new URLSearchParams({ source, url: document.images[0].url })}`);
  assert.equal(image.headers['content-type'], 'image/png');
  assert.equal(image.headers['x-content-type-options'], 'nosniff');
  assert.equal(image.body.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const expectedImage = readFileSync(`${directory}/${source === 'namsan' ? 'namsan/latest-menu.png' : 'dflex/menu.png'}`);
  assert.deepEqual(image.body, expectedImage, `${source}: the original menu pixels are preserved`);
  const file = document.attachments[0];
  const pdf = get(`${source}-pdf`, `/api/attachment?${new URLSearchParams({ url: file.url, name: file.name })}`);
  assert.equal(pdf.body.subarray(0, 5).toString(), '%PDF-');
  assert.equal(pdf.headers['x-content-type-options'], 'nosniff');
  assert.match(pdf.headers['content-disposition'], /attachment;/);
  const outside = JSON.parse(get(`${source}-outside`, `/api/meals?source=${source}&date=2026-10-31`).body);
  assert.equal(outside.success, true);
  assert.equal(outside.isInSourceWeek, false);
  assert.equal(outside.status, 'unavailable');
  assert.equal(outside.restaurants[0].status, 'unavailable');
  assert.deepEqual(outside.restaurants[0].weeklyMenu.week, document.week);
}
const original = JSON.parse(get('sangrok', `/api/meals?date=${date}`).body);
assert.equal(original.success, true);
assert.equal(original.provider, 'sangrok');
assert.deepEqual(original.restaurants.map(restaurant => restaurant.id), ['sangrok-3f', 'sangrok-2f', 'sangrok-1f']);
for (const [label, path] of [
  ['invalid-source', '/api/meals?source=unknown'],
  ['duplicate-source', '/api/meals?source=namsan&source=dflex'],
  ['invalid-date', '/api/meals?source=namsan&date=2026-02-30'],
  ['invalid-image', '/api/meals/image?' + new URLSearchParams({ source: 'namsan', url: 'https://127.0.0.1/cmmn/fileView' })],
]) assert.equal(get(label, path, 400).headers['cache-control'], 'no-store');
const result = { checkedAt: new Date().toISOString(), base, mode, date, checks: observations.length, observations };
writeFileSync(`${directory}/${mode}-http.json`, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ mode, checks: result.checks, providers: 3, weeklyImages: 2, pdfs: 2, result: 'passed' }));
