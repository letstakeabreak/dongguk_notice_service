import { useEffect, useId, useRef, useState } from "react";
import type { Meal, MealProvider, MealRestaurant, MealsResponse, WeeklyMealDocument, WeeklyMealProvider } from "@/types/meals";
import type { Locale, Messages } from "@/lib/i18n";
import { NoticeIcon } from "@/components/notice/NoticeIcon";
import { CustomSelect } from "@/components/notice/CustomSelect";
import { mealDateLabel, sourceWeekDates } from "./dates";
import { parseMealContent, parseMealEmphasis } from "@/lib/MealContent";

const SOURCE_URLS: Record<MealProvider, string> = {
  sangrok: "https://dgucoop.dongguk.edu:44649/store/store.php?w=4",
  namsan: "https://dorm.dongguk.edu/article/food/list",
  dflex: "https://www.dongguk.edu/article/FOODDFLEX/list",
};
const providerFor = (id: MealRestaurant["id"]): MealProvider => id === "namsan" || id === "dflex" ? id : "sangrok";
const menuImageUrl = (provider: WeeklyMealProvider, url: string) => "/api/meals/image?" + new URLSearchParams({ source: provider, url });
const weekLabel = (menu: WeeklyMealDocument) => menu.week.start.replaceAll("-", ".") + " – " + menu.week.end.replaceAll("-", ".");

function MealInline({ text }: { text: string }) {
  return <>{parseMealEmphasis(text).map((part, index) => part.emphasis === "strong"
    ? <strong key={index}>{part.text}</strong>
    : part.emphasis === "em" ? <em key={index}>{part.text}</em> : <span key={index}>{part.text}</span>)}</>;
}

function MealSection({ meal, t, locale }: { meal: Meal; t: Messages; locale: Locale }) {
  const timeLabels = { service: t.mealOperatingHours, break: t.mealBreakTime, "last-order": t.mealLastOrder, sale: t.mealSalesNotice };
  return (
    <section className="meal-section">
      <div className="meal-label-price" lang="ko">
        <h3>{[meal.period, meal.corner].filter(Boolean).join(" · ")}</h3>
        {meal.price && <span className="meal-price">{meal.price}</span>}
      </div>
      {meal.status === "available" ? <ul className="meal-items" lang="ko">{parseMealContent(meal).map((line, index) => {
        if (line.kind === "heading") return <li className="meal-content-heading" key={"heading-" + index}><h4><MealInline text={line.text} /></h4></li>;
        if (line.kind === "time") return <li className="meal-time-row" key={"time-" + index}>
          <span className="meal-time-label" lang={locale}>{timeLabels[line.timeType]}</span>
          <span className="meal-time-value">{line.timeType === "sale" ? <strong><MealInline text={line.text} /></strong> : <MealInline text={line.text} />}</span>
        </li>;
        return <li className={line.price ? "meal-item-priced" : undefined} key={index + "-" + line.text}>
          {line.price ? <><span><MealInline text={line.text} /></span><span className="meal-item-price">{line.price}</span></> : <MealInline text={line.text} />}
        </li>;
      })}</ul> : <p className="meal-meta">{meal.status === "closed" ? t.mealsClosed : t.mealsUnavailable}</p>}
    </section>
  );
}

function WeeklyMenu({ active, menu, provider, restaurantName, t }: { active: boolean; menu: WeeklyMealDocument; provider: WeeklyMealProvider; restaurantName: string; t: Messages }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const [expandedImage, setExpandedImage] = useState(0);
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const id = useId();
  const image = menu.images[expandedImage];
  const imageAlt = restaurantName + " · " + t.weeklyMenuTitle + " · " + weekLabel(menu);
  const failed = (url: string) => setFailedImages((current) => current.includes(url) ? current : [...current, url]);

  useEffect(() => { if (!active) dialog.current?.close(); }, [active]);

  return <section className="weekly-meal-menu" aria-label={t.weeklyMenuTitle}>
    <h3>{t.weeklyMenuTitle}</h3>
    <p className="meal-meta">{t.weeklyMenuImageNote}</p>
    {menu.images.map((item, index) => <figure className="weekly-meal-figure" key={item.url}>
      {failedImages.includes(item.url) ? <p className="meal-state" role="alert">{t.mealImageLoadError}</p> : (
        // eslint-disable-next-line @next/next/no-img-element -- Official images have variable intrinsic dimensions and use a validated same-origin proxy.
        <img className="weekly-meal-image" src={menuImageUrl(provider, item.url)} alt={imageAlt} loading="lazy" onError={() => failed(item.url)} />
      )}
      <button type="button" className="text-action meal-image-expand" disabled={failedImages.includes(item.url)} aria-haspopup="dialog" onClick={(event) => {
        returnFocus.current = event.currentTarget;
        setExpandedImage(index);
        dialog.current?.showModal();
      }}><NoticeIcon name="external" /><span>{t.mealExpandImage}</span></button>
    </figure>)}
    {menu.attachments.length > 0 && <ul className="attachment-list weekly-meal-attachments">
      {menu.attachments.map((file) => <li key={file.url}><a className="text-action meal-menu-file" href={"/api/attachment?" + new URLSearchParams({ url: file.url, name: file.name })} target="_blank" rel="noopener noreferrer" download={file.name}>
        <NoticeIcon name="file" /><span lang="ko">{file.name}</span>
      </a></li>)}
    </ul>}
    <dialog className="meal-image-dialog" ref={dialog} aria-labelledby={id + "-title"} aria-describedby={id + "-hint"} onClose={() => returnFocus.current?.focus()}>
      <div className="meal-image-toolbar">
        <h2 id={id + "-title"}>{t.weeklyMenuTitle}</h2>
        <button type="button" className="text-action" onClick={() => dialog.current?.close()}><NoticeIcon name="close" /><span>{t.close}</span></button>
      </div>
      <div className="meal-image-scroll" tabIndex={0} role="region" aria-label={t.mealImagePanHint}>
        {image && (failedImages.includes(image.url) ? <p className="meal-state" role="alert">{t.mealImageLoadError}</p> : (
          // eslint-disable-next-line @next/next/no-img-element -- Keep the published chart at original resolution for scrolling and reading.
          <img className="meal-image-full" src={menuImageUrl(provider, image.url)} alt={imageAlt} onError={() => failed(image.url)} />
        ))}
      </div>
      <p className="meal-meta" id={id + "-hint"}>{t.mealImagePanHint}</p>
    </dialog>
  </section>;
}

type Props = { active: boolean; locale: Locale; t: Messages; refreshVersion: number; onRefresh: () => void; onLoadingChange: (loading: boolean) => void };
type Result = { key: string; payload: MealsResponse | null; error: boolean };

export function MealsView({ active, locale, t, refreshVersion, onRefresh, onLoadingChange }: Props) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [restaurantId, setRestaurantId] = useState<MealRestaurant["id"]>("sangrok-3f");
  const [result, setResult] = useState<Result | null>(null);
  const provider = providerFor(restaurantId);
  const requestKey = provider + ":" + (selectedDate ?? "today") + ":" + refreshVersion;
  const loading = result?.key !== requestKey;
  const payload = result?.key === requestKey ? result.payload : null;
  const data = payload?.success ? payload : null;
  const restaurant = data?.restaurants.find((item) => item.id === restaurantId);
  const weeklyMenu = restaurant?.weeklyMenu;
  const hasDailyMenu = !!weeklyMenu && !!data?.isInSourceWeek && !!restaurant?.meals.length;
  const checkedAt = data?.collection?.checkedAt;
  const options = [
    { value: "sangrok-3f", label: "상록원3층식당", lang: "ko" },
    { value: "sangrok-2f", label: "상록원2층식당", lang: "ko" },
    { value: "sangrok-1f", label: "상록원1층식당(솥앤누들)", lang: "ko" },
    { value: "namsan", label: t.namsanMeals, lang: locale },
    { value: "dflex", label: t.dflexMeals, lang: locale },
  ];
  const restaurantName = restaurant?.name ?? options.find((item) => item.value === restaurantId)!.label;
  const date = selectedDate ?? payload?.date;
  const week = sourceWeekDates(data?.sourceWeek);
  const sourceUrl = weeklyMenu?.sourceUrl ?? payload?.sourceUrl ?? SOURCE_URLS[provider];
  const failed = !loading && !!result?.error;
  const resultStatus = !data?.isInSourceWeek ? weeklyMenu ? t.mealDateOutsideRange : t.weekUnconfirmed : restaurant?.status === "available" ? t.mealsPublished : restaurant?.status === "closed" ? t.mealsClosed : t.mealsUnavailable;
  const selectRestaurant = (value: string) => {
    const next = value as MealRestaurant["id"];
    if (providerFor(next) !== provider) setSelectedDate(null);
    setRestaurantId(next);
  };

  useEffect(() => { onLoadingChange(active && loading); }, [active, loading, onLoadingChange]);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ source: provider });
    if (selectedDate) query.set("date", selectedDate);
    fetch("/api/meals?" + query, { signal: controller.signal }).then(async (response) => {
      const next = await response.json() as MealsResponse;
      if (controller.signal.aborted) return;
      const matches = (next.provider ?? "sangrok") === provider && (!selectedDate || next.date === selectedDate);
      setResult({ key: requestKey, payload: matches ? next : null, error: !response.ok || !next.success || !matches });
    }).catch((error) => {
      if (!controller.signal.aborted) { console.error("Failed to load meals:", error); setResult({ key: requestKey, payload: null, error: true }); }
    });
    return () => controller.abort();
  }, [active, selectedDate, requestKey, provider]);

  return (
    <main className="meals-workspace" hidden={!active} aria-label={t.navMeals}>
      <aside className="meal-sidebar" aria-label={t.restaurant}>
        <p className="meal-meta">{t.campusMeals}</p>
        {options.map((item) => <button key={item.value} lang={item.lang} className={"text-action restaurant-action" + (restaurantId === item.value ? " is-selected" : "")} aria-current={restaurantId === item.value ? "true" : undefined} onClick={() => selectRestaurant(item.value)}>{item.label}</button>)}
      </aside>
      <section className="meal-main" aria-busy={loading}>
        <div className="meal-content">
          <p className="meal-meta meal-mobile-only">{t.campusMeals}</p>
          <CustomSelect className="meal-restaurant-select meal-mobile-only" label={t.restaurant} value={restaurantId} options={options} onChange={selectRestaurant} />
          <h1 className="meal-restaurant-title" lang={restaurant ? "ko" : options.find((item) => item.value === restaurantId)!.lang}>{restaurantName}</h1>
          <div className="meal-date-heading">
            <h2>{date ? mealDateLabel(date, locale) : t.navMeals}</h2>
            <button className="text-action" onClick={() => { setSelectedDate(null); onRefresh(); }}>{t.today}</button>
          </div>
          {week.length > 0 && <div className="meal-week" role="group" aria-label={t.mealWeekLabel}>
            {week.map((day) => <button key={day} className={"meal-day" + (day === date ? " is-selected" : "")} aria-pressed={day === date} aria-label={mealDateLabel(day, locale)} onClick={() => setSelectedDate(day)}>
              <span>{mealDateLabel(day, locale, true)}</span><span>{Number(day.slice(8))}</span>
            </button>)}
          </div>}
          {data && (weeklyMenu ? <div className="meal-source-meta">
            <p className="meal-meta">{t.mealPublishedPeriod} · {weekLabel(weeklyMenu)}</p>
            <p className="meal-meta">{t.mealPublishedDate} · {weeklyMenu.publishedDate.replaceAll("-", ".")}</p>
          </div> : <p className="meal-meta">{t.officialMeals} · {data.sourceDate.replaceAll("-", ".")}</p>)}
          {data?.collection?.stale && checkedAt && <p className="meal-meta meal-refresh-notice" role="status">{t.mealRefreshDelayed}<br />{t.mealLastChecked} · <time dateTime={checkedAt}>{new Intl.DateTimeFormat(locale, { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, timeZoneName: "short" }).format(new Date(checkedAt))}</time></p>}
          <span className="sr-only">{t.mealsOriginalNote}</span>
          <span className="sr-only" role="status" aria-atomic="true">{active && !loading && !failed && data && <><span lang="ko">{restaurant?.name}</span>{" · "}{mealDateLabel(data.date, locale)}{" · "}{resultStatus}</>}</span>
          {loading ? <p className="meal-state" role="status">{t.mealsLoading}</p> : failed ? <p className="meal-state" role="alert">{t.mealsFetchError}</p> : weeklyMenu && provider !== "sangrok" ? <>
            {!data?.isInSourceWeek && <p className="meal-state meal-reference-notice" role="status">{t.mealDateOutsideRange}<br />{t.mealLatestReference}</p>}
            {hasDailyMenu && restaurant && data ? <>
              {weeklyMenu.text?.method === "google-vision" && <p className="meal-meta">{t.mealRecognizedTextNote}</p>}
              <div className="meal-sections" key={restaurant.id + "-" + data.date}>{restaurant.meals.map((meal, index) => <MealSection key={meal.period + "-" + meal.corner + "-" + index} meal={meal} t={t} locale={locale} />)}</div>
              <details className="meal-original" key={provider + ":" + weeklyMenu.sourceUrl + ":" + refreshVersion}>
                <summary className="text-action"><span>{t.mealOriginalWeeklyMenu}</span><NoticeIcon name="chevron" /></summary>
                <div className="meal-original-content">
                  <p className="meal-meta">{t.mealOriginalDetailsNote}</p>
                  <WeeklyMenu active={active} menu={weeklyMenu} provider={provider} restaurantName={restaurantName} t={t} />
                </div>
              </details>
            </> : <>
              {data?.isInSourceWeek && <p className="meal-meta">{weeklyMenu.text?.status === "pending" ? t.mealTextPending : t.mealTextUnavailable}</p>}
              <WeeklyMenu key={provider + ":" + weeklyMenu.sourceUrl + ":" + refreshVersion} active={active} menu={weeklyMenu} provider={provider} restaurantName={restaurantName} t={t} />
            </>}
          </> : !data?.isInSourceWeek ? <p className="meal-state">{t.weekUnconfirmed}</p> : restaurant?.status !== "available" ? <p className="meal-state">{restaurant?.status === "closed" ? t.mealsClosed : t.mealsUnavailable}</p> : (
            <div className="meal-sections" key={restaurant.id + "-" + data.date}>{restaurant.meals.map((meal, index) => <MealSection key={meal.period + "-" + meal.corner + "-" + index} meal={meal} t={t} locale={locale} />)}</div>
          )}
          <a className="text-action meal-source" href={sourceUrl} target="_blank" rel="noopener noreferrer"><NoticeIcon name="external" /><span>{t.mealSource}</span></a>
          <p className="meal-meta">{t.mealDisclaimer}</p>
        </div>
      </section>
    </main>
  );
}
