import { NextResponse } from 'next/server';
import { NoticeScraper } from '@/lib/NoticeScraper';

export const dynamic = 'force-dynamic';

export async function GET() {
  const scraper = new NoticeScraper();

  try {
    const notices = await scraper.fetchGeneralNotices();

    let latestNoticeWithContent = null;
    if (notices.length > 0) {
      const { content, attachments } = await scraper.fetchNoticeDetail(notices[0]);
      latestNoticeWithContent = { ...notices[0], content, attachments };
    }

    return NextResponse.json({
      success: true,
      count: notices.length,
      latestNotice: latestNoticeWithContent,
      data: notices
    });
  } catch (error: any) {
    console.error('Request processing error:', error);
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  }
}
