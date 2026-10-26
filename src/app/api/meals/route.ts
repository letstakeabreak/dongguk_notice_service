import { NextResponse } from 'next/server';
import { MealScraper, MEAL_SOURCE_URL, mealSourceUrl, seoulDate, validMealDate, weeklyMealResponse } from '@/lib/MealScraper';
import { fetchWeeklyMealWithText } from '@/lib/WeeklyMealText';
import { getMealDocumentStore } from '@/lib/MealDocumentStore';
import type { MealProvider, MealsError } from '@/types/meals';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    const params = new URL(request.url).searchParams;
    const date = params.get('date') ?? seoulDate();
    const source = params.get('source') ?? 'sangrok';
    const provider: MealProvider | null = source === 'sangrok' || source === 'namsan' || source === 'dflex' ? source : null;
    const sourceUrl = provider === 'namsan' ? 'https://dorm.dongguk.edu/article/food/list' : provider === 'dflex' ? 'https://www.dongguk.edu/article/FOODDFLEX/list' : validMealDate(date) ? mealSourceUrl(date) : MEAL_SOURCE_URL;
    const error = (message: string, status: number) => NextResponse.json({
        success: false, status: 'error', error: message, campus: 'seoul', date, ...(provider ? { provider } : {}),
        sourceDate: null, sourceDateLabel: null, sourceWeek: null, isInSourceWeek: false,
        sourceUrl,
        fetchedAt: new Date().toISOString(), restaurants: [],
    } satisfies MealsError, { status, headers: { 'Cache-Control': 'no-store' } });
    if (!provider || params.getAll('source').length > 1 || params.getAll('date').length > 1) return error('Use one supported source and date', 400);
    if (!validMealDate(date)) return error('Invalid date; use YYYY-MM-DD', 400);
    try {
        const cached = provider === 'sangrok' ? null : await getMealDocumentStore().getOrRefresh(provider, date, previous => fetchWeeklyMealWithText(provider, date, previous));
        const data = cached
            ? { ...weeklyMealResponse(cached.document, provider as Exclude<MealProvider, 'sangrok'>, date, cached.fetchedAt), collection: { checkedAt: cached.lastCheckedAt, stale: cached.stale, refreshError: cached.refreshError } }
            : { ...await new MealScraper().fetchMeals(date), provider };
        const cache = provider !== 'sangrok' && params.has('date') ? 'public, max-age=0, s-maxage=300, stale-while-revalidate=60' : 'no-store';
        return NextResponse.json(data, { headers: { 'Cache-Control': cache } });
    } catch {
        console.error('Meal source unavailable');
        return error('Meals unavailable', 502);
    }
}
