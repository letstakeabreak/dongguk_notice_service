import type { MealWeek } from "@/types/meals";

export function sourceWeekDates(week: MealWeek | null | undefined): string[] {
  if (!week) return [];
  const start = Date.parse(`${week.start}T00:00:00Z`);
  const end = Date.parse(`${week.end}T00:00:00Z`);
  const days = (end - start) / 86_400_000 + 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isInteger(days) || days < 1 || days > 7) return [];
  if (new Date(start).toISOString().slice(0, 10) !== week.start || new Date(end).toISOString().slice(0, 10) !== week.end) return [];
  return Array.from({ length: days }, (_, index) => new Date(start + index * 86_400_000).toISOString().slice(0, 10));
}

export function mealDateLabel(date: string, locale: string, weekdayOnly = false): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Seoul",
    ...(weekdayOnly ? { weekday: locale === "vi" ? "narrow" : "short" } : { month: "long", day: "numeric", weekday: "long" }),
  }).format(new Date(`${date}T12:00:00+09:00`));
}
