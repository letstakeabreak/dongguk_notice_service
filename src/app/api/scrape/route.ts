import { NextResponse } from 'next/server';
import { NoticeScraper } from '@/lib/NoticeScraper';

export const dynamic = 'force-dynamic';

export async function GET() {
  const scraper = new NoticeScraper();

  try {
    const notices = await scraper.fetchGeneralNotices();

    // Fetch attachments for each notice so the feed can show attachment indicators.
    // Limit concurrency to avoid spamming the origin server.
    const CONCURRENCY = 5;
    const results: typeof notices = [];

    for (let i = 0; i < notices.length; i += CONCURRENCY) {
      const slice = notices.slice(i, i + CONCURRENCY);
      const details = await Promise.all(slice.map(async (n) => {
        try {
          const { attachments } = await scraper.fetchNoticeDetail(n as any);
          return { ...n, attachments };
        } catch (e) {
          return n;
        }
      }));
      results.push(...details);
    }

    let latestNoticeWithContent = null;
    if (results.length > 0) {
      try {
        const { content, attachments } = await scraper.fetchNoticeDetail(results[0]);
        latestNoticeWithContent = { ...results[0], content, attachments };
      } catch (err) {
        console.warn('Could not fetch detail for latest notice:', results[0].id, err);
        latestNoticeWithContent = null;
      }
    }

    if (!latestNoticeWithContent) {
      console.warn('No latest notice with content could be prepared; client will fall back to list first item.');
    }

    return NextResponse.json({
      success: true,
      count: results.length,
      latestNotice: latestNoticeWithContent,
      data: results
    });
  } catch (error: any) {
    console.error('Request processing error:', error);
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  }
}
