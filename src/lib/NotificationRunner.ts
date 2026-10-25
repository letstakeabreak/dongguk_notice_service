import { randomUUID } from 'node:crypto';
import type { Notice } from './NoticeScraper';
import type { DeliverySummary, PushService } from './PushService';
import type { SubscriptionStore } from './SubscriptionStore';

export interface NotificationCheckResult {
    scope: 'GENERALNOTICES';
    state: 'busy' | 'baseline' | 'complete' | 'pending';
    discovered: number;
    pending: number;
    subscribers: number;
    sourceUnavailable: boolean;
    delivery: DeliverySummary;
}

async function sourceWithinBudget(fetchNotices: () => Promise<Notice[]>): Promise<Notice[]> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([fetchNotices(), new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('Notice source timed out')), 15_000);
        })]);
    } finally { clearTimeout(timer); }
}

// Delivery is at least once: a crash after provider acceptance but before recording
// that acceptance can repeat a push. Normal retries skip recorded recipients.
export async function runNotificationCheck(
    store: SubscriptionStore,
    push: PushService,
    fetchNotices: () => Promise<Notice[]>,
    clock: () => number = Date.now,
): Promise<NotificationCheckResult> {
    const deadline = clock() + 30_000;
    const token = randomUUID();
    const result: NotificationCheckResult = {
        scope: 'GENERALNOTICES', state: 'busy', discovered: 0, pending: 0, subscribers: 0,
        sourceUnavailable: false, delivery: { sent: 0, expired: 0, failed: 0, deferred: 0 },
    };
    if (!await store.acquire(token)) return result;
    try {
        let baseline = false;
        let notices: Notice[] = [];
        try {
            notices = await sourceWithinBudget(fetchNotices);
            if (!notices.length || notices.length > 120 || notices.some(notice =>
                notice.category !== 'GENERALNOTICES' || !/^\d{1,20}$/.test(notice.id) || !notice.title)) throw new Error();
        } catch { result.sourceUnavailable = true; }
        if (!result.sourceUnavailable) {
            const discoveredAt = clock();
            const oldestFirst = [...notices].sort((a, b) => a.date.localeCompare(b.date) ||
                (BigInt(a.id) < BigInt(b.id) ? -1 : BigInt(a.id) > BigInt(b.id) ? 1 : 0));
            const observed = await store.observe(token, oldestFirst.map(notice => ({
                id: notice.id, title: Array.from(notice.title).slice(0, 180).join(''), discoveredAt,
            })), notices[0].id);
            baseline = observed.initialized;
            result.discovered = observed.discovered;
        }

        const subscriptions = await store.list();
        result.subscribers = subscriptions.length;
        for (const notice of await store.pending()) {
            if (clock() >= deadline) break;
            await store.renew(token);
            const completed = await store.completed(notice.id);
            // A new subscriber shouldn't receive the backlog from before they joined.
            const remaining = subscriptions.filter(sub => sub.createdAt <= notice.discoveredAt && !completed.has(sub.id));
            let finished = true;
            for (let i = 0; i < remaining.length; i += 10) {
                if (clock() >= deadline) {
                    result.delivery.deferred += remaining.length - i;
                    finished = false;
                    break;
                }
                await store.renew(token);
                const batch = remaining.slice(i, i + 10);
                const deliveries = await Promise.allSettled(batch.map(sub => push.sendNotification(sub, {
                    title: '🔔 새 공지사항', body: notice.title,
                    url: `/?notice=${notice.id}`, noticeId: notice.id,
                })));
                const accepted: string[] = [];
                deliveries.forEach((delivery, index) => {
                    if (delivery.status === 'rejected') {
                        result.delivery.failed++;
                        finished = false;
                    } else {
                        result.delivery[delivery.value]++;
                        accepted.push(batch[index].id);
                    }
                });
                await store.record(token, notice.id, accepted);
            }
            if (finished && clock() < deadline) await store.complete(token, notice.id);
            else await store.defer(token, notice.id);
        }
        result.pending = await store.pendingCount();
        result.state = result.pending ? 'pending' : baseline ? 'baseline' : 'complete';
        return result;
    } finally {
        await store.release(token);
    }
}
