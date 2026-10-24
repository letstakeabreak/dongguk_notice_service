import { NextRequest, NextResponse } from 'next/server';
import { PushService } from '@/lib/PushService';
import { NoticeScraper } from '@/lib/NoticeScraper';
import { validCronAuthorization } from '@/lib/RequestSecurity';

// Store the last known notice ID to detect new notices
let lastNoticeId: string | null = null;

export async function GET(request: NextRequest) {
    if (!validCronAuthorization(request.headers.get('authorization'), process.env.CRON_SECRET)) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    try {
        const scraper = new NoticeScraper();
        const notices = await scraper.fetchGeneralNotices();

        if (notices.length === 0) {
            return NextResponse.json({ message: 'No notices found' });
        }

        const latestNotice = notices[0];

        // Check if this is a new notice
        if (lastNoticeId && lastNoticeId !== latestNotice.id) {
            // New notice detected! Send push notifications
            const pushService = PushService.getInstance();
            await pushService.sendToAll({
                title: '🔔 새 공지사항',
                body: latestNotice.title,
                url: `/?notice=${latestNotice.id}`,
            });

            lastNoticeId = latestNotice.id;

            return NextResponse.json({
                message: 'New notice detected and notifications sent',
                notice: latestNotice,
                subscribers: pushService.getSubscriptions().length,
            });
        }

        // Update the last notice ID if it's the first check
        if (!lastNoticeId) {
            lastNoticeId = latestNotice.id;
        }

        return NextResponse.json({
            message: 'No new notices',
            latestNoticeId: latestNotice.id,
            subscribers: PushService.getInstance().getSubscriptions().length,
        });
    } catch (error) {
        console.error('Notify error:', error);
        return NextResponse.json(
            { error: 'Failed to check for new notices' },
            { status: 500 }
        );
    }
}
