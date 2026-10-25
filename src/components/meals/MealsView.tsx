import { useEffect, useState } from "react";
import type { Meal, MealRestaurant, MealsResponse } from "@/types/meals";
import type { Locale, Messages } from "@/lib/i18n";
import { NoticeIcon } from "@/components/notice/NoticeIcon";
import { mealDateLabel, sourceWeekDates } from "./dates";

const COOP_SOURCE = "https://dgucoop.dongguk.edu:44649/store/store.php?w=4";
const OTHER_RESTAURANTS = [
  { key: "namsanMeals", url: "https://dorm.dongguk.edu/article/food/list" },
  { key: "dflexMeals", url: "https://www.dongguk.edu/article/FOODDFLEX/list" },
] as const;

function OtherRestaurants({ t }: { t: Messages }) {
  return <>
    {OTHER_RESTAURANTS.map(({ key, url }) => <a key={key} className="text-action" href={url} target="_blank" rel="noopener noreferrer"><NoticeIcon name="external" /><span>{t[key]}</span></a>)}
  </>;
}

function MealSection({ meal, t }: { meal: Meal; t: Messages }) {
  return (
    <section className="meal-section">
      <div className="meal-label-price" lang="ko">
        <h3>{[meal.period, meal.corner].filter(Boolean).join(" · ")}</h3>
        {meal.price && <span className="meal-price">{meal.price}</span>}
      </div>
      {meal.status === "available" ? <ul className="meal-items" lang="ko">{meal.items.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul> : <p className="meal-meta">{meal.status === "closed" ? t.mealsClosed : t.mealsUnavailable}</p>}
    </section>
  );
}

type Props = { active: boolean; locale: Locale; t: Messages; refreshVersion: number; onRefresh: () => void; onLoadingChange: (loading: boolean) => void };
type Result = { key: string; payload: MealsResponse | null; error: boolean };

export function MealsView({ active, locale, t, refreshVersion, onRefresh, onLoadingChange }: Props) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [restaurantId, setRestaurantId] = useState<MealRestaurant["id"]>("sangrok-3f");
  const [result, setResult] = useState<Result | null>(null);
  const requestKey = `${selectedDate ?? "today"}:${refreshVersion}`;
  const loading = result?.key !== requestKey;
  const data = result?.payload?.success ? result.payload : null;
  const restaurant = data?.restaurants.find((item) => item.id === restaurantId) ?? data?.restaurants[0];
  const date = selectedDate ?? result?.payload?.date;
  const week = sourceWeekDates(data?.sourceWeek);
  const sourceUrl = result?.payload?.sourceUrl ?? COOP_SOURCE;
  const failed = !loading && !!result?.error;
  const resultStatus = !data?.isInSourceWeek ? t.weekUnconfirmed : restaurant?.status === "available" ? t.mealsPublished : restaurant?.status === "closed" ? t.mealsClosed : t.mealsUnavailable;

  useEffect(() => { onLoadingChange(active && loading); }, [active, loading, onLoadingChange]);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const url = selectedDate ? `/api/meals?date=${encodeURIComponent(selectedDate)}` : "/api/meals";
    fetch(url, { signal: controller.signal }).then(async (response) => {
      const payload = await response.json() as MealsResponse;
      if (!controller.signal.aborted) setResult({ key: requestKey, payload, error: !response.ok || !payload.success });
    }).catch((error) => {
      if (!controller.signal.aborted) { console.error("Failed to load meals:", error); setResult({ key: requestKey, payload: null, error: true }); }
    });
    return () => controller.abort();
  }, [active, selectedDate, requestKey]);

  return (
    <main className="meals-workspace" hidden={!active} aria-label={t.navMeals}>
      <aside className="meal-sidebar" aria-label={t.restaurant}>
        <p className="meal-meta">{t.campusMeals}</p>
        {data?.restaurants.map((item) => <button key={item.id} lang="ko" className={`text-action restaurant-action${restaurant?.id === item.id ? " is-selected" : ""}`} aria-current={restaurant?.id === item.id ? "true" : undefined} onClick={() => setRestaurantId(item.id)}>{item.name}</button>)}
        <hr /><p className="meal-meta">{t.otherRestaurants}</p><OtherRestaurants t={t} />
      </aside>
      <section className="meal-main" aria-busy={loading}>
        <div className="meal-content">
          <p className="meal-meta meal-mobile-only">{t.campusMeals}</p>
          <label className="meal-restaurant-select meal-mobile-only">
            <span className="meal-select-chevron"><NoticeIcon name="chevron" /></span>
            <span lang="ko">{restaurant?.name ?? t.restaurant}</span>
            <select lang="ko" aria-label={t.restaurant} value={restaurant?.id ?? ""} disabled={!data?.restaurants.length} onChange={(event) => setRestaurantId(event.target.value as MealRestaurant["id"])}>
              {!data?.restaurants.length && <option value="">{t.restaurant}</option>}
              {data?.restaurants.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <h1 className="meal-restaurant-title" lang="ko">{restaurant?.name ?? t.navMeals}</h1>
          <div className="meal-date-heading">
            <h2>{date ? mealDateLabel(date, locale) : t.navMeals}</h2>
            <button className="text-action" onClick={() => { setSelectedDate(null); onRefresh(); }}>{t.today}</button>
          </div>
          {week.length > 0 && <div className="meal-week" role="group" aria-label={t.mealWeekLabel}>
            {week.map((day) => <button key={day} className={`meal-day${day === date ? " is-selected" : ""}`} aria-pressed={day === date} aria-label={mealDateLabel(day, locale)} onClick={() => setSelectedDate(day)}>
              <span>{mealDateLabel(day, locale, true)}</span><span>{Number(day.slice(8))}</span>
            </button>)}
          </div>}
          {data && <p className="meal-meta">{t.officialMeals} · {data.sourceDate.replaceAll("-", ".")}</p>}
          <span className="sr-only">{t.mealsOriginalNote}</span>
          <span className="sr-only" role="status" aria-atomic="true">{active && !loading && !failed && data && <><span lang="ko">{restaurant?.name}</span>{" · "}{mealDateLabel(data.date, locale)}{" · "}{resultStatus}</>}</span>
          {loading ? <p className="meal-state" role="status">{t.mealsLoading}</p> : failed ? <p className="meal-state" role="alert">{t.mealsFetchError}</p> : !data?.isInSourceWeek ? <p className="meal-state">{t.weekUnconfirmed}</p> : restaurant?.status !== "available" ? <p className="meal-state">{restaurant?.status === "closed" ? t.mealsClosed : t.mealsUnavailable}</p> : (
            <div className="meal-sections" key={`${restaurant.id}-${data.date}`}>{restaurant.meals.map((meal, index) => <MealSection key={`${meal.period}-${meal.corner}-${index}`} meal={meal} t={t} />)}</div>
          )}
          <a className="text-action meal-source" href={sourceUrl} target="_blank" rel="noopener noreferrer"><NoticeIcon name="external" /><span>{t.mealSource}</span></a>
          <p className="meal-meta">{t.mealDisclaimer}</p>
          <div className="meal-other-mobile meal-mobile-only"><OtherRestaurants t={t} /></div>
        </div>
      </section>
    </main>
  );
}
