import { NextResponse } from 'next/server';
import { fetchUniversityAttachment, safeDownloadName, universityDownloadUrl } from '@/lib/RequestSecurity';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const value = params.get('url');
  let url: URL;
  try {
    if (!value) throw new Error('Missing URL');
    url = universityDownloadUrl(value);
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid download URL' }, { status: 400 });
  }

  try {
    const remote = await fetchUniversityAttachment(url.href);
    const name = safeDownloadName(params.get('name') || url.searchParams.get('filerealname') || 'download');
    const encoded = encodeURIComponent(name).replace(/['()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    return new Response(remote.body, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="download"; filename*=UTF-8''${encoded}`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch {
    return NextResponse.json({ success: false, error: 'Attachment unavailable' }, { status: 502 });
  }
}
