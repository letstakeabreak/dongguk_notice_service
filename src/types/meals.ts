export type MealStatus = 'available' | 'closed' | 'unavailable';
export type MealProvider = 'sangrok' | 'namsan' | 'dflex';
export type WeeklyMealProvider = Exclude<MealProvider, 'sangrok'>;

export interface WeeklyMealDocument {
    title: string;
    publishedDate: string;
    week: MealWeek;
    sourceUrl: string;
    images: { url: string; alt: string }[];
    attachments: { name: string; url: string }[];
    days?: { date: string; meals: Meal[] }[];
    text?: {
        status: 'ready' | 'unavailable' | 'pending';
        method: 'pdf-text' | 'google-vision' | 'none';
        reason?: string;
        fingerprint: string;
    };
}

export interface Meal {
    period: string;
    corner: string;
    status: MealStatus;
    items: string[];
    /** Optional prices aligned with items; notes and side dishes have null entries. */
    itemPrices?: (string | null)[];
    price: string | null;
    hours: string[];
}

export interface MealRestaurant {
    id: 'sangrok-3f' | 'sangrok-2f' | 'sangrok-1f' | WeeklyMealProvider;
    name: string;
    status: MealStatus;
    sourceStatus: MealStatus;
    meals: Meal[];
    weeklyMenu?: WeeklyMealDocument;
}

export interface MealWeek {
    start: string;
    end: string;
}

interface MealsMetadata {
    provider?: MealProvider;
    campus: 'seoul';
    date: string;
    sourceUrl: string;
    fetchedAt: string;
    collection?: { checkedAt: string; stale: boolean; refreshError: boolean };
}

export interface MealsSuccess extends MealsMetadata {
    success: true;
    status: MealStatus;
    sourceDate: string;
    sourceDateLabel: string;
    sourceWeek: MealWeek;
    isInSourceWeek: boolean;
    restaurants: MealRestaurant[];
}

export interface MealsError extends MealsMetadata {
    success: false;
    status: 'error';
    error: string;
    sourceDate: null;
    sourceDateLabel: null;
    sourceWeek: null;
    isInSourceWeek: false;
    restaurants: [];
}

export type MealsResponse = MealsSuccess | MealsError;
