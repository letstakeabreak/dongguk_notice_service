import { NextResponse } from 'next/server';
import { NoticeScraper } from '@/lib/NoticeScraper';

export const dynamic = 'force-dynamic';

export async function GET() {
  const scraper = new NoticeScraper();

  try {
    // Fetch up to 120 notices (approx 6 pages)
    const notices = await scraper.fetchGeneralNotices(120);

    // Fetch attachments for each notice so the feed can show attachment indicators.
    // Limit concurrency to avoid spamming the origin server.
    const CONCURRENCY = 5;
    const results: typeof notices = [];
    let latestNoticeWithContent = null;

    // Only fetch details for the first 20 items to keep specific performance high
    const DETAIL_LIMIT = 20;
    const noticesToEnrich = notices.slice(0, DETAIL_LIMIT);

    for (let i = 0; i < noticesToEnrich.length; i += CONCURRENCY) {
      const slice = noticesToEnrich.slice(i, i + CONCURRENCY);
      const details = await Promise.all(slice.map(async (n) => {
        try {
          const { content, attachments } = await scraper.fetchNoticeDetail(n);
          if (n.id === notices[0].id) latestNoticeWithContent = { ...n, content, attachments };
          return { ...n, attachments };
        } catch {
          return n;
        }
      }));
      results.push(...details);
    }

    // Append the rest of the notices without details
    if (notices.length > DETAIL_LIMIT) {
      results.push(...notices.slice(DETAIL_LIMIT));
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
  } catch (error) {
    console.error('Request processing error:', error);
    return NextResponse.json({
      success: false,
      error: 'Failed to fetch notices'
    }, { status: 502 });
  }
}
