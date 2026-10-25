// Local UI fixture: browser -> 3102 -> existing Next dev server 3100; no API forwarding.
const http = require('node:http');
const port = 3102;
let mode = 'normal', detailMode = 'normal', delay = 150;
const counts = { scrape: 0, detail: 0, blockedApi: 0 };
const attachment = { name: '모집 안내문.pdf', url: 'https://www.dongguk.edu/cmmn/fileDown.do?atchFileId=fixture1&fileSn=1' };
const notices = [
  { id: '1001', title: '2026학년도 2학기 국가장학금 신청 안내', date: '2026.10.23.', category: 'GENERALNOTICES', link: `http://127.0.0.1:${port}/__fixture-source/1001`, content: '<p>2026학년도 2학기 국가장학금 신청을 안내합니다.</p><p>신청 기간과 제출 서류를 확인해 주세요.</p>', attachments: [] },
  { id: '108', title: '제21기 동국108리더스 모집 안내', date: '2026.10.22.', category: 'GENERALNOTICES', link: `http://127.0.0.1:${port}/__fixture-source/108`, content: '<p>제21기 동국108리더스를 모집합니다.</p><p>지원 자격과 모집 일정을 확인하고 신청해 주세요.</p><p>자세한 내용은 첨부된 모집 안내문을 참고해 주세요.</p>', attachments: [attachment] },
];
function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}
function fixturePdf() {
  const stream = 'BT /F1 14 Tf 40 100 Td (Local test fixture only.) Tj ET';
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];
  let body = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(body)); body += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = Buffer.byteLength(body);
  body += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return body;
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  if (url.pathname === '/__fixture') {
    if (req.method === 'POST') {
      if (['normal', 'empty', 'error'].includes(url.searchParams.get('mode'))) mode = url.searchParams.get('mode');
      if (['normal', 'error'].includes(url.searchParams.get('detail'))) detailMode = url.searchParams.get('detail');
      if (url.searchParams.has('delay')) delay = Math.max(0, Math.min(2000, Number(url.searchParams.get('delay')) || 0));
    }
    return json(res, 200, { mode, detailMode, detailDelayMs: delay, counts, fixtureIds: notices.map(notice => notice.id) });
  }
  if (url.pathname === '/api/scrape') {
    counts.scrape++;
    if (mode === 'error') return json(res, 503, { success: false, error: 'Local fixture list unavailable' });
    const data = mode === 'empty' ? [] : notices.map(({ content, ...notice }) => notice);
    return json(res, 200, { success: true, count: data.length, latestNotice: data.length ? notices[0] : null, data });
  }
  if (url.pathname.startsWith('/api/scrape/')) {
    counts.detail++;
    const notice = notices.find(item => item.id === url.pathname.split('/').pop());
    return setTimeout(() => {
      if (detailMode === 'error') return json(res, 503, { success: false, error: 'Local fixture detail unavailable' });
      if (!notice) return json(res, 404, { success: false, error: 'Unknown fixture notice' });
      json(res, 200, { success: true, data: { id: notice.id, content: notice.content, attachments: notice.attachments } });
    }, delay);
  }
  if (url.pathname === '/api/attachment') {
    res.writeHead(200, { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="fixture.pdf"', 'cache-control': 'no-store' });
    return res.end(fixturePdf());
  }
  if (url.pathname.startsWith('/api/')) { counts.blockedApi++; return json(res, 503, { success: false, error: 'Real API and push disabled in local fixture' }); }
  if (url.pathname.startsWith('/__fixture-source/')) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end('<h1>로컬 테스트 원문</h1><p>실제 대학 사이트를 호출하지 않는 UI fixture입니다.</p>');
  }
  const upstream = http.request({ hostname: '127.0.0.1', port: 3100, path: req.url, method: req.method, headers: { ...req.headers, host: '127.0.0.1:3100' } }, response => { res.writeHead(response.statusCode, response.headers); response.pipe(res); });
  upstream.on('error', () => { if (!res.headersSent) json(res, 502, { error: 'Local Next dev server unavailable' }); else res.end(); });
  req.pipe(upstream);
});
server.on('upgrade', (req, socket, head) => {
  const upstream = http.request({ hostname: '127.0.0.1', port: 3100, path: req.url, headers: { ...req.headers, host: '127.0.0.1:3100' } });
  upstream.on('upgrade', (response, peer, upstreamHead) => {
    socket.write(`HTTP/1.1 ${response.statusCode} Switching Protocols\r\n${Object.entries(response.headers).map(([key, value]) => `${key}: ${value}`).join('\r\n')}\r\n\r\n`);
    if (head.length) peer.write(head); if (upstreamHead.length) socket.write(upstreamHead);
    peer.pipe(socket); socket.pipe(peer);
  });
  upstream.on('error', () => socket.destroy()); upstream.end();
});
server.listen(port, '127.0.0.1', () => console.log(JSON.stringify({ url: `http://127.0.0.1:${port}`, pid: process.pid, upstream: 'http://127.0.0.1:3100', notices: notices.map(({ id, title, date }) => ({ id, title, date })), control: 'POST /__fixture?mode=normal|empty|error&detail=normal|error&delay=150' })));
