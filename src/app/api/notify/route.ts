import { NextRequest, NextResponse } from 'next/server';
import { PushConfigurationError, PushService } from '@/lib/PushService';
import { NoticeScraper } from '@/lib/NoticeScraper';
import { NotificationStoreError } from '@/lib/SubscriptionStore';
import { runNotificationCheck } from '@/lib/NotificationRunner';
import { validCronAuthorization } from '@/lib/RequestSecurity';

export const maxDuration = 60;

export async function GET(request: NextRequest) {
    const headers = { 'Cache-Control': 'no-store' };
    if (!validCronAuthorization(request.headers.get('authorization'), process.env.CRON_SECRET)) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers });
    }
    try {
        const push = PushService.getInstance();
        // Notification subscriptions currently cover the general notice board only.
        const result = await runNotificationCheck(push.store, push, () => new NoticeScraper().fetchGeneralNotices(120));
        const status = result.sourceUnavailable ? 502 : result.state === 'pending' ? 503 : result.state === 'busy' ? 202 : 200;
        return NextResponse.json(result, {
            status, headers: { ...headers, ...(status === 503 ? { 'Retry-After': '1800' } : {}) },
        });
    } catch (error) {
        console.error('Notification check failed');
        return NextResponse.json(
            { error: error instanceof PushConfigurationError ? 'Notifications not configured' : 'Notification check unavailable' },
            { status: error instanceof PushConfigurationError || error instanceof NotificationStoreError ? 503 : 502, headers }
        );
    }
}
