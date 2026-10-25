import { NextResponse } from 'next/server';
import { NoticeScraper } from '@/lib/NoticeScraper';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (typeof id !== 'string' || !/^\d{1,20}$/.test(id)) {
    return NextResponse.json({ success: false, error: 'Missing id parameter' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const scraper = new NoticeScraper();

  try {
    // Create a minimal notice object with link built from id so existing fetchDetail can use it
    const notice = {
      id,
      title: '',
      date: '',
      link: `https://www.dongguk.edu/article/GENERALNOTICES/detail/${id}`,
      category: 'GENERALNOTICES'
    };

    const { content, attachments } = await scraper.fetchNoticeDetail(notice);

    return NextResponse.json({ success: true, data: { id, content, attachments } }, {
      headers: { 'Cache-Control': 'public, max-age=0, s-maxage=300' }
    });
  } catch (error) {
    console.error('Detail fetch error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch notice' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
