import { NextRequest, NextResponse } from 'next/server';
import { PushConfigurationError, PushService } from '@/lib/PushService';
import { boundedJson, validPushEndpoint, validPushSubscription } from '@/lib/RequestSecurity';

export async function POST(request: NextRequest) {
    try {
        const subscription = await boundedJson(request);
        if (!validPushSubscription(subscription)) {
            return NextResponse.json({ error: 'Invalid subscription' }, { status: 400 });
        }

        const pushService = PushService.getInstance();
        pushService.addSubscription(subscription);

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Subscription rejected');
        return NextResponse.json(
            { error: error instanceof PushConfigurationError ? 'Notifications not configured' : 'Failed to subscribe' },
            { status: error instanceof PushConfigurationError ? 503 : 400 }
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
        pushService.removeSubscription(endpoint);

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Unsubscribe rejected');
        return NextResponse.json(
            { error: error instanceof PushConfigurationError ? 'Notifications not configured' : 'Failed to unsubscribe' },
            { status: error instanceof PushConfigurationError ? 503 : 400 }
        );
    }
}
