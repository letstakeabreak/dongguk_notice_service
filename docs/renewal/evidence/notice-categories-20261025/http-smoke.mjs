/** GET-only notice smoke. Requires Node's TypeScript stripping for the shared catalog.
 * node --experimental-strip-types <this-file> --base URL --mode rust|frontend
 *   --transport fetch|vercel --out result.json
 * vercel uses the current CLI login; no token or raw authentication headers are saved.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { NOTICE_CATEGORIES } from '../../../../src/lib/notice-categories.ts';

const args = new Map();
for (let index = 2; index < process.argv.length; index += 2) args.set(process.argv[index], process.argv[index + 1]);
const base = args.get('--base')?.replace(/\/$/, '');
const mode = args.get('--mode') ?? 'frontend';
const transport = args.get('--transport') ?? 'fetch';
const output = args.get('--out');
if (!base || !output || !['rust', 'frontend'].includes(mode) || !['fetch', 'vercel'].includes(transport)) throw new Error('Usage: --base URL --mode rust|frontend --transport fetch|vercel --out result.json');
const root = fileURLToPath(new URL('../../../../', import.meta.url));
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'dongguk-notice-smoke-'));
const execute = promisify(execFile);
const report = { checkedAt: new Date().toISOString(), base, mode, transport, categories: [], invalid: [], bidAttachment: null };
const listPath = mode === 'rust' ? '/api/notices' : '/api/scrape';
let sequence = 0;
async function request(route) {
    if (transport === 'fetch') {
        const response = await fetch(`${base}${route}`, { signal: AbortSignal.timeout(50_000) });
        return { status: response.status, headers: response.headers, bytes: new Uint8Array(await response.arrayBuffer()) };
    }
    const file = path.join(temp, String(sequence++));
    const { stdout } = await execute('npx', ['--yes', 'vercel@65.2.0', 'curl', route, '--deployment', base, '--', '--silent', '--show-error', '--max-time', '50', '--dump-header', `${file}.headers`, '--output', file, '--write-out', '%{http_code}'], { cwd: mode === 'rust' ? path.join(root, 'rust-api') : root, timeout: 60_000, maxBuffer: 1024 * 1024 });
    const headers = new Headers();
    for (const line of (await fs.readFile(`${file}.headers`, 'utf8')).split(/\r?\n/)) {
        const colon = line.indexOf(':');
        if (colon > 0) headers.set(line.slice(0, colon), line.slice(colon + 1).trim());
    }
    return { status: Number(stdout.match(/(\d{3})\s*$/)?.[1]), headers, bytes: new Uint8Array(await fs.readFile(file)) };
}
const json = response => JSON.parse(Buffer.from(response.bytes).toString('utf8'));
try {
    for (const category of NOTICE_CATEGORIES) {
        const item = { key: category.key };
        try {
            const started = Date.now();
            const response = await request(`${listPath}?category=${category.key}`);
            const payload = json(response);
            const rows = payload.data ?? [];
            Object.assign(item, { status: response.status, count: rows.length, ms: Date.now() - started, backend: response.headers.get('x-notice-backend'), first: rows[0] ?? null, reportedError: payload.error ?? null, pass: response.status === 200 && payload.success === true && rows.length > 0 && rows.length <= 120 && new Set(rows.map(row => row.id)).size === rows.length && rows.every(row => row.category === category.board && row.link === `${category.origin}/article/${category.board}/detail/${row.id}`) });
            if (mode === 'frontend' && rows.length) {
                const selected = category.key === 'bid' ? rows.find(row => row.id === '216037') ?? rows[0] : rows[0];
                const detail = await request(`/api/scrape/${selected.id}?category=${category.key}`);
                const content = json(detail);
                item.detail = { id: selected.id, status: detail.status, contentLength: content.data?.content?.length ?? 0, attachmentCount: content.data?.attachments?.length ?? 0, reportedError: content.error ?? null, pass: detail.status === 200 && content.success === true && content.data.category === category.board && (!!content.data.content || !!content.data.attachments?.length) };
                item.pass &&= item.detail.pass;
                if (category.key === 'bid' && content.data?.attachments?.length) {
                    const attachment = content.data.attachments[0];
                    const file = await request(`/api/attachment?${new URLSearchParams({ url: attachment.url, name: attachment.name })}`);
                    report.bidAttachment = { name: attachment.name, origin: new URL(attachment.url).origin, status: file.status, bytes: file.bytes.length, first4: Buffer.from(file.bytes.subarray(0, 4)).toString('ascii'), pass: file.status === 200 && Buffer.from(file.bytes.subarray(0, 4)).toString('ascii') === '%PDF' };
                }
            }
        } catch (error) { item.pass = false; item.error = error.message; }
        report.categories.push(item);
        console.log(JSON.stringify({ category: item.key, status: item.status, count: item.count, pass: item.pass, error: item.error }));
    }
    for (const query of ['category=all', 'category=', 'category=general&category=bid']) {
        try {
            const response = await request(`${listPath}?${query}`);
            const detail = mode === 'frontend' ? await request(`/api/scrape/216037?${query}`) : null;
            report.invalid.push({ query, status: response.status, detailStatus: detail?.status, pass: response.status === 400 && response.headers.get('cache-control') === 'no-store' && (!detail || detail.status === 400 && detail.headers.get('cache-control') === 'no-store') });
        } catch (error) { report.invalid.push({ query, pass: false, error: error.message }); }
    }
    report.pass = report.categories.every(item => item.pass) && report.invalid.every(item => item.pass) && (mode === 'rust' || report.bidAttachment?.pass === true);
    await fs.mkdir(path.dirname(output), { recursive: true });
    await fs.writeFile(output, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ pass: report.pass, categories: report.categories.length, invalid: report.invalid, output }));
    if (!report.pass) process.exitCode = 1;
} finally { await fs.rm(temp, { recursive: true, force: true }); }
