import { NextRequest, NextResponse } from 'next/server';
import { PushService } from '@/lib/PushService';

export async function POST(request: NextRequest) {
    try {
        const subscription = await request.json();

        const pushService = PushService.getInstance();
        pushService.addSubscription(subscription);

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Subscription error:', error);
        return NextResponse.json(
            { error: 'Failed to subscribe' },
            { status: 500 }
        );
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const { endpoint } = await request.json();

        const pushService = PushService.getInstance();
        pushService.removeSubscription(endpoint);

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Unsubscribe error:', error);
        return NextResponse.json(
            { error: 'Failed to unsubscribe' },
            { status: 500 }
        );
    }
}
