const { spawnSync } = require('node:child_process');
const { readFileSync, writeFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const base = process.argv[2];
const mode = process.argv[3];
assert.ok(['staged', 'production'].includes(mode));
assert.equal(new URL(base).protocol, 'https:');
const directory = 'docs/renewal/evidence/custom-assets-20261026';
const observations = [];
process.umask(0o077);
function get(label, path) {
  const output = `/tmp/dongguk-controls-${mode}-${label}.body`;
  const args = ['--silent', '--show-error', '--max-time', '50', '--output', output, '--write-out', '%{http_code}'];
  const result = mode === 'production'
    ? spawnSync('curl', [base + path, ...args], { encoding: 'utf8', timeout: 60000 })
    : spawnSync('npx', ['--yes', 'vercel@65.2.0', 'curl', path, '--deployment', base, '--', ...args], { encoding: 'utf8', timeout: 60000 });
  assert.equal(result.status, 0, `${label}: request completed`);
  assert.equal(Number(result.stdout.trim()), 200, `${label}: HTTP 200`);
  const bytes = readFileSync(output);
  observations.push({ label, path, status: 200, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
  return bytes;
}
assert.match(get('home', '/').toString(), /notice-app/);
const list = JSON.parse(get('list', '/api/scrape?category=general'));
assert.equal(list.success, true);
assert.equal(list.count, 120);
const positive = list.data.filter(row => row.hasAttachment === true);
assert.ok(positive.length > 0);
assert.equal(list.data.filter(row => row.hasAttachment === false).length, 0);
const selected = list.data.find(row => row.id === '26766751') ?? positive[0];
assert.equal(selected.hasAttachment, true);
const detail = JSON.parse(get('detail', `/api/scrape/${selected.id}?category=general`));
assert.equal(detail.success, true);
assert.ok(detail.data.attachments.length > 0);
const file = detail.data.attachments[0];
const download = get('attachment', `/api/attachment?${new URLSearchParams({ url: file.url, name: file.name })}`);
assert.ok(download.length > 100);
assert.doesNotMatch(download.subarray(0, 100).toString(), /^\s*<(?:!doctype|html)/i);
const assets = JSON.parse(readFileSync(`${directory}/figma-assets.json`, 'utf8'));
assert.equal(assets.icons.length, 18);
for (const icon of assets.icons) {
  const bytes = get(icon.name, `/renewal/controls/${icon.name}.svg`);
  assert.deepEqual(bytes, readFileSync(icon.path));
}
for (const name of ['icon-192.png', 'badge-72.png', 'favicon.ico']) {
  const bytes = get(name.replaceAll('.', '-'), `/${name}`);
  assert.deepEqual(bytes, readFileSync(name === 'favicon.ico' ? `src/app/${name}` : `public/${name}`));
}
const result = { checkedAt: new Date().toISOString(), deployment: base, mode, checks: observations.length, listCount: list.count, positiveIndicators: positive.length, actualAttachment: { id: selected.id, count: detail.data.attachments.length, name: file.name, bytes: download.length }, observations };
writeFileSync(`${directory}/${mode}-http.json`, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ checks: result.checks, positiveIndicators: positive.length, actualFiles: detail.data.attachments.length, result: 'passed' }));
