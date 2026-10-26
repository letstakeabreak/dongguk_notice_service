import { NextResponse } from 'next/server';
import { getMealDocumentStore } from '@/lib/MealDocumentStore';
import { fetchWeeklyMealWithText } from '@/lib/WeeklyMealText';
import { seoulDate, validMealDate } from '@/lib/MealScraper';
import { validCronAuthorization } from '@/lib/RequestSecurity';
import type { WeeklyMealProvider } from '@/types/meals';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET(request: Request) {
    const headers = { 'Cache-Control': 'no-store' };
    if (!validCronAuthorization(request.headers.get('authorization'), process.env.CRON_SECRET)) {
        return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401, headers });
    }
    const params = new URL(request.url).searchParams;
    const source = params.get('source');
    const date = params.get('date') ?? seoulDate();
    if ([...params.keys()].some(key => key !== 'source' && key !== 'date') || params.getAll('source').length > 1 ||
        params.getAll('date').length > 1 || source !== null && source !== 'namsan' && source !== 'dflex' || !validMealDate(date)) {
        return NextResponse.json({ success: false, error: 'Use one supported source and date' }, { status: 400, headers });
    }
    const providers: WeeklyMealProvider[] = source ? [source as WeeklyMealProvider] : ['namsan', 'dflex'];
    const results = await Promise.all(providers.map(async provider => {
        try {
            const result = await getMealDocumentStore().getOrRefresh(provider, date, previous => fetchWeeklyMealWithText(provider, date, previous), { force: true });
            return { provider, success: !result.stale, state: result.state, storage: result.storage, stale: result.stale, refreshError: result.refreshError,
                fetchedAt: result.fetchedAt, lastCheckedAt: result.lastCheckedAt, lastAttemptAt: result.lastAttemptAt, fingerprint: result.fingerprint,
                sourceUrl: result.document.sourceUrl, week: result.document.week };
        } catch { return { provider, success: false, state: 'error' as const }; }
    }));
    const success = results.every(result => result.success);
    const busy = results.some(result => result.state === 'busy');
    return NextResponse.json({ success, date, results }, { status: success ? busy ? 202 : 200 : 503, headers: { ...headers, ...(!success || busy ? { 'Retry-After': '60' } : {}) } });
}
