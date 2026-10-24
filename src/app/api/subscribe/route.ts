import { NextRequest, NextResponse } from 'next/server';
import { PushService } from '@/lib/PushService';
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
    } catch {
        console.error('Subscription rejected');
        return NextResponse.json(
            { error: 'Failed to subscribe' },
            { status: 400 }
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
    } catch {
        console.error('Unsubscribe rejected');
        return NextResponse.json(
            { error: 'Failed to unsubscribe' },
            { status: 400 }
        );
    }
}
