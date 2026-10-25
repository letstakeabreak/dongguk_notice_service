import webpush from 'web-push';
import { validPushSubscription } from './RequestSecurity';
import { SubscriptionStore } from './SubscriptionStore';

export interface PushSubscription {
    endpoint: string;
    keys: {
        p256dh: string;
        auth: string;
    };
}

export class PushConfigurationError extends Error {}

export interface DeliverySummary {
    sent: number;
    expired: number;
    failed: number;
    deferred: number;
}

export class PushService {
    private static instance: PushService;
    public readonly store: SubscriptionStore;

    private constructor() {
        // Initialize web-push with VAPID keys
        const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        const privateKey = process.env.VAPID_PRIVATE_KEY;
        const subject = process.env.VAPID_SUBJECT || 'mailto:admin@dongguk-notice.app';

        if (!publicKey || !privateKey) {
            throw new PushConfigurationError('VAPID keys not configured');
        }

        try {
            webpush.setVapidDetails(subject, publicKey, privateKey);
        } catch {
            throw new PushConfigurationError('Invalid VAPID configuration');
        }
        this.store = new SubscriptionStore();
    }

    public static getInstance(): PushService {
        if (!PushService.instance) {
            PushService.instance = new PushService();
        }
        return PushService.instance;
    }

    public async addSubscription(subscription: PushSubscription): Promise<string> {
        if (!validPushSubscription(subscription)) throw new Error('Invalid push subscription');
        return this.store.upsert(subscription);
    }

    public async removeSubscription(endpoint: string): Promise<void> {
        await this.store.remove(endpoint);
    }

    public async getSubscriptions(): Promise<PushSubscription[]> {
        return this.store.list();
    }

    public async sendNotification(
        subscription: PushSubscription,
        payload: { title: string; body: string; url?: string; noticeId?: string }
    ): Promise<'sent' | 'expired'> {
        if (!validPushSubscription(subscription)) throw new Error('Invalid push subscription');
        try {
            await webpush.sendNotification(
                subscription,
                JSON.stringify(payload),
                { timeout: 10_000 }
            );
            return 'sent';
        } catch (error) {
            const status = error && typeof error === 'object' && 'statusCode' in error ? error.statusCode : undefined;
            if (status === 404 || status === 410) {
                await this.removeSubscription(subscription.endpoint);
                return 'expired';
            }
            // A temporary provider failure must reach the scheduler for retry.
            // Do not log provider errors: they may include private endpoints.
            throw new Error('Push delivery failed');
        }
    }

    public async sendToAll(payload: {
        title: string;
        body: string;
        url?: string;
        noticeId?: string;
    }): Promise<DeliverySummary> {
        const summary: DeliverySummary = { sent: 0, expired: 0, failed: 0, deferred: 0 };
        const subscriptions = await this.getSubscriptions();
        const started = Date.now();
        for (let i = 0; i < subscriptions.length; i += 10) {
            if (Date.now() - started >= 30_000) {
                summary.deferred = subscriptions.length - i;
                break;
            }
            const results = await Promise.allSettled(subscriptions.slice(i, i + 10).map((sub) => this.sendNotification(sub, payload)));
            for (const result of results) {
                if (result.status === 'rejected') summary.failed++;
                else summary[result.value]++;
            }
        }
        return summary;
    }
}
