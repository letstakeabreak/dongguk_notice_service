import { NextResponse } from 'next/server';
import { NoticeScraper } from '@/lib/NoticeScraper';

export const dynamic = 'force-dynamic';

export async function GET() {
  const scraper = new NoticeScraper();

  try {
    // Read summaries only; the client requests the selected notice's detail.
    const notices = await scraper.fetchGeneralNotices(120);

    return NextResponse.json({
      success: true,
      count: notices.length,
      latestNotice: null,
      data: notices
    }, {
      headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' }
    });
  } catch (error) {
    console.error('Request processing error:', error);
    return NextResponse.json({
      success: false,
      error: 'Failed to fetch notices'
    }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
