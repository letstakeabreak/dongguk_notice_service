import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    universityDownloadUrl, universityAttachmentFromScript, fetchUniversityAttachment, MAX_ATTACHMENT_BYTES,
    validPushEndpoint, validPushSubscription, validCronAuthorization, boundedJson, safeDownloadName,
} from '../src/lib/RequestSecurity.ts';
import { sanitizeNoticeHtml } from '../src/lib/NoticeHtml.ts';

const universityUrl = 'https://www.dongguk.edu/cmmn/fileDown.do?filename=notice.pdf';

test('attachment URLs require the exact university origin and download path', () => {
    assert.equal(universityDownloadUrl(universityUrl).hostname, 'www.dongguk.edu');
    for (const value of [
        'https://www.dongguk.edu.evil.test/cmmn/fileDown.do',
        'https://www.dongguk.edu@127.0.0.1/cmmn/fileDown.do',
        'https://www.dongguk.edu:444/cmmn/fileDown.do',
        'http://www.dongguk.edu/cmmn/fileDown.do',
        'https://www.dongguk.edu/other?next=fileDown.do',
    ]) assert.throws(() => universityDownloadUrl(value));
});

test('bid attachments accept only the verified host, download path and bid file directory', async () => {
    const bid = 'https://gm.dongguk.edu/cmmn/fileDown.do?filename=spec.pdf&filepath=/gm/files/article/bid/216037/&filerealname=spec.pdf';
    assert.equal(universityDownloadUrl(bid).origin, 'https://gm.dongguk.edu');
    for (const value of [bid.replace('gm.dongguk.edu', 'gm.dongguk.edu.attacker.test'), bid.replace('/article/bid/', '/article/other/'), bid.replace('/cmmn/fileDown.do', '/other'), 'https://gm.dongguk.edu/cmmn/fileDown.do?filename=x']) assert.throws(() => universityDownloadUrl(value));
    const response = await fetchUniversityAttachment(bid, async (url, options) => {
        assert.equal(options.headers.Referer, 'https://gm.dongguk.edu');
        return new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04]));
    });
    assert.equal((await response.arrayBuffer()).byteLength, 4);
});

test('Namsan meal PDFs accept only the verified dorm board directory and unambiguous file arguments', async () => {
    const dorm = 'https://dorm.dongguk.edu/cmmn/fileDown.do?' + new URLSearchParams({ filename: '261026 주간메뉴표(수정).pdf', filepath: '/dorm/files/article/food/216072/', filerealname: '74DD50D6D21540D7BF6CF840CB1C9935.pdf' });
    assert.equal(universityDownloadUrl(dorm).origin, 'https://dorm.dongguk.edu');
    for (const value of [dorm.replace('dorm.dongguk.edu', 'dorm.dongguk.edu.attacker.test'), dorm.replace('dorm.dongguk.edu', 'dorm.dongguk.edu:443'), dorm.replace('food%2F216072', 'other%2F216072'), `${dorm}&filepath=/dorm/files/article/food/216072/`, `${dorm}&redirect=https://attacker.test`, dorm.replace('74DD50D6D21540D7BF6CF840CB1C9935.pdf', '../secret.pdf'), `${dorm}#`, `${dorm} `, 'https://dorm.dongguk.edu/cmmn/fileDown.do?filename=x.pdf']) assert.throws(() => universityDownloadUrl(value));
    const response = await fetchUniversityAttachment(dorm, async (url, options) => {
        assert.equal(options.headers.Referer, 'https://dorm.dongguk.edu');
        return new Response('%PDF-1.7\nfixture');
    });
    assert.match(await response.text(), /^%PDF-/);
});

test('attachment fetch rejects external redirects without contacting their target', async () => {
    const requested = [];
    await assert.rejects(fetchUniversityAttachment(universityUrl, async (url, options) => {
        requested.push(url.href);
        assert.equal(options.redirect, 'manual');
        assert.ok(options.signal instanceof AbortSignal);
        return new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data/' } });
    }));
    assert.deepEqual(requested, [universityUrl]);
});

test('attachment fetch follows only validated redirects and bounds responses', async () => {
    let count = 0;
    const response = await fetchUniversityAttachment(universityUrl, async () => {
        if (count++ === 0) return new Response(null, { status: 302, headers: { location: '/cmmn/fileDown.do?filename=next.pdf' } });
        return new Response('file');
    });
    assert.equal(await response.text(), 'file');
    assert.equal(count, 2);
    await assert.rejects(fetchUniversityAttachment(universityUrl, async () => new Response('x', {
        headers: { 'content-length': String(MAX_ATTACHMENT_BYTES + 1) },
    })));
    await assert.rejects(fetchUniversityAttachment(universityUrl, async () => new Response(new Uint8Array(MAX_ATTACHMENT_BYTES + 1))));
    const oversized = await fetchUniversityAttachment(universityUrl, async () => new Response(new ReadableStream({
        start(controller) { controller.enqueue(new Uint8Array(512)); controller.enqueue(new Uint8Array(MAX_ATTACHMENT_BYTES)); controller.close(); },
    })));
    await assert.rejects(oversized.arrayBuffer(), /Attachment too large/);
});

test('university downGO arguments preserve commas, parentheses, percent signs and reserved query characters', () => {
    const name = '개별 학위수여식, 학위복(20260209) 100% & 안내.xlsx';
    const attachment = universityAttachmentFromScript(`javascript:downGO('${name}','/files/article/GENERALNOTICES/26763359/','real&file.xlsx');`);
    assert.equal(attachment.name, name);
    const url = new URL(attachment.url);
    assert.equal(url.searchParams.get('filename'), name);
    assert.equal(url.searchParams.get('filepath'), '/files/article/GENERALNOTICES/26763359/');
    assert.equal(url.searchParams.get('filerealname'), 'real&file.xlsx');
    assert.equal(universityAttachmentFromScript("downGO('only two','arguments')"), null);
});

test('HTTP 200 university error pages are rejected even when labelled as a download', async () => {
    await assert.rejects(fetchUniversityAttachment(universityUrl, async () => new Response(new ReadableStream({
        start(controller) {
            for (const text of ['<ht', 'ml>\n<h2>Could not get file name</h2>']) controller.enqueue(new TextEncoder().encode(text));
            controller.close();
        },
    }), { headers: { 'content-type': 'application/x-msdownload;charset=utf-8' } })), /HTML error page/);
    await assert.rejects(fetchUniversityAttachment(universityUrl, async () => new Response('<!doctype html><title>Error</title>', {
        headers: { 'content-type': 'text/html' },
    })), /HTML error page/);
});

test('validated downloads preserve file bytes and safe content headers while streaming', async () => {
    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
    const response = await fetchUniversityAttachment(universityUrl, async () => new Response(bytes, {
        headers: { 'content-type': 'application/octet-stream', 'content-length': '4', 'set-cookie': 'not-forwarded=true' },
    }));
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
    assert.equal(response.headers.get('content-length'), '4');
    assert.equal(response.headers.get('content-type'), 'application/octet-stream');
    assert.equal(response.headers.has('set-cookie'), false);
});

test('third-party notice HTML retains formatting and removes executable markup', () => {
    const html = sanitizeNoticeHtml('<p>공지 <strong>중요</strong></p><script>alert(1)</script><img src="https://www.dongguk.edu/a.png" onerror="alert(2)"><a href="javascript:alert(3)">bad</a><iframe src="https://evil.test"></iframe>');
    assert.match(html, /<strong>중요<\/strong>/);
    assert.match(html, /https:\/\/www.dongguk.edu\/a.png/);
    assert.doesNotMatch(html, /script|onerror|javascript:|iframe/);
    assert.match(sanitizeNoticeHtml('<a href="https://example.com">link</a>'), /rel="noopener noreferrer"/);
});

test('push subscription cannot target a private or attacker-controlled server', () => {
    for (const endpoint of ['http://localhost/a', 'https://127.0.0.1/a', 'https://169.254.169.254/a', 'https://fcm.googleapis.com.evil.test/a']) {
        assert.equal(validPushEndpoint(endpoint), false);
    }
    const sub = {
        endpoint: 'https://fcm.googleapis.com/fcm/send/example',
        keys: { p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64)]).toString('base64url'), auth: Buffer.alloc(16).toString('base64url') },
    };
    assert.equal(validPushSubscription(sub), true);
    assert.equal(validPushSubscription({ ...sub, keys: { p256dh: 'bad', auth: 'bad' } }), false);
});

test('cron fails closed without a configured secret and requires the exact bearer token', () => {
    assert.equal(validCronAuthorization(null, undefined), false);
    assert.equal(validCronAuthorization('Bearer guessed', '0123456789abcdef'), false);
    assert.equal(validCronAuthorization('Bearer 0123456789abcdef', '0123456789abcdef'), true);
});

test('subscription bodies are bounded even without Content-Length', async () => {
    const headers = { 'content-type': 'application/json' };
    assert.deepEqual(await boundedJson(new Request('https://example.test', { method: 'POST', headers, body: '{"ok":true}' })), { ok: true });
    await assert.rejects(boundedJson(new Request('https://example.test', { method: 'POST', headers, body: JSON.stringify({ value: 'x'.repeat(9000) }) })));
    assert.equal(safeDownloadName('a\r\n"/\\b.pdf'), 'a_____b.pdf');
});
