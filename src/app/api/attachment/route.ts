import { NextResponse } from 'next/server';
import { NoticeScraper } from '@/lib/NoticeScraper';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const url = searchParams.get('url');
    const name = searchParams.get('name') || undefined;

    if (!url) {
      return NextResponse.json({ success: false, error: 'Missing url parameter' }, { status: 400 });
    }

    // Basic validation: only allow downloads from the university host and known fileDown path
    const allowedPrefix = 'https://www.dongguk.edu';
    if (!url.startsWith(allowedPrefix) || !/fileDown\.do/.test(url)) {
      return NextResponse.json({ success: false, error: 'Invalid download URL' }, { status: 400 });
    }

    // Fetch the remote resource server-side so the browser gets a proper Content-Disposition
    let remoteRes: Response | undefined;
    // Try a couple times (small retry) to handle intermittent upstream hiccups
    let attempt = 0;
    let lastErr: unknown = null;
    for (; attempt < 2; attempt++) {
      try {
        remoteRes = await fetch(url, {
          headers: {
            Referer: 'https://www.dongguk.edu',
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
        });
        // break if success-ish; we'll handle non-ok after loop
        break;
      } catch (err) {
        lastErr = err;
        console.warn(`Attachment proxy attempt ${attempt + 1} failed:`, err);
        // wait a little before retrying
        await new Promise((r) => setTimeout(r, 250));
      }
    }

    if (!remoteRes) {
      console.warn('Attachment proxy fetch never succeeded, redirecting to original URL', lastErr);
      return NextResponse.redirect(url);
    }

    if (!remoteRes || !remoteRes.ok || !remoteRes.body) {
      console.warn('Attachment proxy upstream non-ok, redirecting to original URL', remoteRes?.status);
      return NextResponse.redirect(url);
    }

    // Log some diagnostics to help debug intermittent failures
    try {
      console.info('Attachment proxy upstream OK', {
        status: remoteRes.status,
        contentDisposition: remoteRes.headers.get('content-disposition'),
        contentLength: remoteRes.headers.get('content-length'),
      });
    } catch (err) {
      // ignore logging errors in edge runtime
    }

    // Determine filename: prefer explicit name param, fall back to filerealname query param in url
    let filename = name || 'download';
    try {
      const u = new URL(url, 'https://www.dongguk.edu');
      const filereal = u.searchParams.get('filerealname');
      if (!name && filereal) filename = filereal;
    } catch (err) {
      // ignore
    }

    // Ensure filename is safe
    filename = filename.replace(/\"/g, '').trim();

    const headers = new Headers();
    const contentType = remoteRes.headers.get('content-type') || 'application/octet-stream';
    headers.set('Content-Type', contentType);

    // RFC 5987 encoding for non-ascii filenames
    const encoded = encodeURIComponent(filename).replace(/'/g, '%27');
    headers.set('Content-Disposition', `attachment; filename="${filename}"; filename*=UTF-8''${encoded}`);

    return new Response(remoteRes.body, {
      status: 200,
      headers,
    });
  } catch (error: any) {
    console.error('Attachment proxy error:', error);
    return NextResponse.json({ success: false, error: 'Internal error' }, { status: 500 });
  }
}
