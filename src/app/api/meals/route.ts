import { NextResponse } from 'next/server';
import { MealScraper, MEAL_SOURCE_URL, mealSourceUrl, seoulDate, validMealDate } from '@/lib/MealScraper';
import type { MealsError } from '@/types/meals';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    const date = new URL(request.url).searchParams.get('date') ?? seoulDate();
    const error = (message: string, status: number) => NextResponse.json({
        success: false, status: 'error', error: message, campus: 'seoul', date,
        sourceDate: null, sourceDateLabel: null, sourceWeek: null, isInSourceWeek: false,
        sourceUrl: validMealDate(date) ? mealSourceUrl(date) : MEAL_SOURCE_URL,
        fetchedAt: new Date().toISOString(), restaurants: [],
    } satisfies MealsError, { status, headers: { 'Cache-Control': 'no-store' } });
    if (!validMealDate(date)) return error('Invalid date; use YYYY-MM-DD', 400);
    try {
        return NextResponse.json(await new MealScraper().fetchMeals(date), { headers: { 'Cache-Control': 'no-store' } });
    } catch {
        console.error('Meal source unavailable');
        return error('Meals unavailable', 502);
    }
}
