import webpush from 'web-push';
import { validPushSubscription } from './RequestSecurity';

export interface PushSubscription {
    endpoint: string;
    keys: {
        p256dh: string;
        auth: string;
    };
}

export class PushService {
    private static instance: PushService;
    private subscriptions: PushSubscription[] = [];

    private constructor() {
        // Initialize web-push with VAPID keys
        const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        const privateKey = process.env.VAPID_PRIVATE_KEY;
        const subject = process.env.VAPID_SUBJECT || 'mailto:admin@dongguk-notice.app';

        if (!publicKey || !privateKey) {
            throw new Error('VAPID keys not configured');
        }

        webpush.setVapidDetails(subject, publicKey, privateKey);
    }

    public static getInstance(): PushService {
        if (!PushService.instance) {
            PushService.instance = new PushService();
        }
        return PushService.instance;
    }

    public addSubscription(subscription: PushSubscription): void {
        if (!validPushSubscription(subscription)) throw new Error('Invalid push subscription');
        // Check if subscription already exists
        const exists = this.subscriptions.some(
            (sub) => sub.endpoint === subscription.endpoint
        );
        if (!exists) {
            if (this.subscriptions.length >= 1000) throw new Error('Subscription capacity reached');
            this.subscriptions.push(subscription);
        }
    }

    public removeSubscription(endpoint: string): void {
        this.subscriptions = this.subscriptions.filter(
            (sub) => sub.endpoint !== endpoint
        );
    }

    public getSubscriptions(): PushSubscription[] {
        return this.subscriptions;
    }

    public async sendNotification(
        subscription: PushSubscription,
        payload: { title: string; body: string; url?: string }
    ): Promise<void> {
        if (!validPushSubscription(subscription)) return;
        try {
            await webpush.sendNotification(
                subscription as any,
                JSON.stringify(payload),
                { timeout: 10_000 }
            );
        } catch (error) {
            console.error('Error sending notification:', error);
            // If subscription is invalid, remove it
            if ((error as any).statusCode === 410) {
                this.removeSubscription(subscription.endpoint);
            }
        }
    }

    public async sendToAll(payload: {
        title: string;
        body: string;
        url?: string;
    }): Promise<void> {
        const promises = this.subscriptions.map((sub) =>
            this.sendNotification(sub, payload)
        );
        await Promise.all(promises);
    }
}
