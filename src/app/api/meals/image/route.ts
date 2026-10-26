import { NextResponse } from 'next/server';
import { fetchMealImage, mealImageUrl, type MealImageSource } from '@/lib/MealMedia';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    const params = new URL(request.url).searchParams;
    let source: MealImageSource;
    let value: string;
    const error = (message: string, status: number) => NextResponse.json({ success: false, error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
    try {
        const selected = params.get('source');
        if ([...params.keys()].length !== 2 || params.getAll('source').length !== 1 || params.getAll('url').length !== 1 ||
            (selected !== 'namsan' && selected !== 'dflex')) throw new Error('Invalid meal image source');
        source = selected;
        value = mealImageUrl(source, params.get('url') ?? '').href;
    } catch {
        return error('Invalid meal image URL', 400);
    }
    try {
        return await fetchMealImage(source, value);
    } catch {
        return error('Meal image unavailable', 502);
    }
}
