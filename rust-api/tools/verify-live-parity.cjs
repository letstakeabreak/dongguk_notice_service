const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'evidence');
fs.mkdirSync(output, { recursive: true });
const node = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/expected-notices.json')));
const capture = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/capture.json')));
const started = Date.now();
const execution = spawnSync(path.join(root, 'target/debug/examples/fetch-notices'), [], { encoding: 'utf8' });
if (execution.status !== 0) throw new Error(execution.stderr || 'Rust execution failed');
const elapsedMs = Date.now() - started;
const response = JSON.parse(execution.stdout);
const fields = ['id', 'title', 'date', 'link', 'category'];
const allFieldsEqual = node.length === response.data.length && node.every((notice, index) => fields.every(field => notice[field] === response.data[index][field]));
const idsInOrderEqual = JSON.stringify(node.map(notice => notice.id)) === JSON.stringify(response.data.map(notice => notice.id));
const observation = {
    checkedAt: new Date().toISOString(),
    evidenceLevel: 'Local Rust debug executable reads real university HTTPS pages; compared with captured real Node results, not a deployed Vercel benchmark',
    nodeCaptureTime: capture.checkedAt,
    nodeCaptureElapsedMs: capture.elapsedMs,
    rustElapsedMs: elapsedMs,
    nodeCount: node.length,
    rustCount: response.count,
    allFieldsEqual,
    idsInOrderEqual,
    ids: response.data.map(notice => notice.id),
};
fs.writeFileSync(path.join(output, 'live-parity.json'), JSON.stringify(observation, null, 2) + '\n');
fs.writeFileSync(path.join(output, 'live-rust-notices.json'), JSON.stringify(response, null, 2) + '\n');
console.log(JSON.stringify({ ...observation, ids: `[${response.data.length} IDs in evidence/live-parity.json]` }, null, 2));
if (!allFieldsEqual || !idsInOrderEqual) process.exitCode = 1;
