export type MealStatus = 'available' | 'closed' | 'unavailable';

export interface Meal {
    period: string;
    corner: string;
    status: MealStatus;
    items: string[];
    price: string | null;
    hours: string[];
}

export interface MealRestaurant {
    id: 'sangrok-3f' | 'sangrok-2f' | 'sangrok-1f';
    name: string;
    status: MealStatus;
    sourceStatus: MealStatus;
    meals: Meal[];
}

export interface MealWeek {
    start: string;
    end: string;
}

interface MealsMetadata {
    campus: 'seoul';
    date: string;
    sourceUrl: string;
    fetchedAt: string;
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
