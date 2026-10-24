import { NextResponse } from 'next/server';
import { NoticeScraper } from '@/lib/NoticeScraper';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, context: any) {
  // Next.js context.params may be a Promise in some versions; handle both
  let params = context?.params;
  if (params && typeof params.then === 'function') {
    params = await params;
  }

  const id = params?.id;
  if (typeof id !== 'string' || !/^\d{1,20}$/.test(id)) {
    return NextResponse.json({ success: false, error: 'Missing id parameter' }, { status: 400 });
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

    const { content, attachments } = await scraper.fetchNoticeDetail(notice as any);

    return NextResponse.json({ success: true, data: { id, content, attachments } });
  } catch (error: any) {
    console.error('Detail fetch error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch notice' }, { status: 502 });
  }
}
