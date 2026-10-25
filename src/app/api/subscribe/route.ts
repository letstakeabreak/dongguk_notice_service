import { NextRequest, NextResponse } from 'next/server';
import { PushConfigurationError, PushService } from '@/lib/PushService';
import { boundedJson, validPushEndpoint, validPushSubscription } from '@/lib/RequestSecurity';
import { NotificationStoreError, SubscriptionCapacityError } from '@/lib/SubscriptionStore';

export async function POST(request: NextRequest) {
    try {
        const subscription = await boundedJson(request);
        if (!validPushSubscription(subscription)) {
            return NextResponse.json({ error: 'Invalid subscription' }, { status: 400 });
        }

        const pushService = PushService.getInstance();
        const subscriptionId = await pushService.addSubscription(subscription);

        return NextResponse.json({ success: true, subscriptionId }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        console.error('Subscription rejected');
        return NextResponse.json(
            { error: error instanceof PushConfigurationError ? 'Notifications not configured' : 'Failed to subscribe' },
            { status: error instanceof PushConfigurationError || error instanceof NotificationStoreError ? 503 : error instanceof SubscriptionCapacityError ? 429 : 400, headers: { 'Cache-Control': 'no-store' } }
        );
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const body = await boundedJson(request);
        const endpoint = body && typeof body === 'object' && 'endpoint' in body ? body.endpoint : undefined;
        if (!validPushEndpoint(endpoint)) {
            return NextResponse.json({ error: 'Invalid endpoint' }, { status: 400 });
        }

        const pushService = PushService.getInstance();
        await pushService.removeSubscription(endpoint);

        return NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        console.error('Unsubscribe rejected');
        return NextResponse.json(
            { error: error instanceof PushConfigurationError ? 'Notifications not configured' : 'Failed to unsubscribe' },
            { status: error instanceof PushConfigurationError || error instanceof NotificationStoreError ? 503 : 400, headers: { 'Cache-Control': 'no-store' } }
        );
    }
}
