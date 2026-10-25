import { NextResponse } from 'next/server';
import { NoticeScraper } from '@/lib/NoticeScraper';
import { getNoticeCategory } from '@/lib/notice-categories';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const query = new URL(request.url).searchParams;
  const category = getNoticeCategory(query.get('category'));
  if (!category || query.getAll('category').length > 1) {
    return NextResponse.json({ success: false, error: 'Invalid notice category' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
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
      link: `${category.origin}/article/${category.board}/detail/${id}`,
      category: category.board
    };

    const { content, attachments } = await scraper.fetchNoticeDetail(notice);

    return NextResponse.json({ success: true, data: { id, category: category.board, content, attachments } }, {
      headers: { 'Cache-Control': 'public, max-age=0, s-maxage=300' }
    });
  } catch (error) {
    console.error('Detail fetch error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch notice' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
