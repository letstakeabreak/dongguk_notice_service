"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { Notice } from "@/lib/NoticeScraper";
import { messages, noticeCategoryLabels, type Locale, type MessageKey } from "@/lib/i18n";
import { getNoticeCategory, type NoticeCategoryKey } from "@/lib/notice-categories";
import { NoticeHeader } from "@/components/notice/NoticeHeader";
import { NoticeFeed } from "@/components/notice/NoticeFeed";
import { NoticeDetail } from "@/components/notice/NoticeDetail";
import { NoticeIcon } from "@/components/notice/NoticeIcon";
import { StatusBanner } from "@/components/notice/StatusBanner";
import { getPushRegistration, noticeIdFromSearch, restorePushSubscription, savePushSubscription } from "@/components/notice/notifications";
import { MealsView } from "@/components/meals/MealsView";

type DetailResult = { id: string; category: NoticeCategoryKey; data?: Pick<Notice, "content" | "attachments">; error?: MessageKey };

export default function Page() {
  return <Suspense fallback={<div className="notice-app"><p className="notice-status" role="status">{messages.ko.loadingNotices}</p></div>}><Home /></Suspense>;
}

function Home() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const isMeals = searchParams.get("view") === "meals";
  const category = (getNoticeCategory(searchParams.get("category")) ?? getNoticeCategory(null)!).key;
  const [locale, setLocale] = useState<Locale>("ko");
  const t = messages[locale];
  const [mealRefreshVersion, setMealRefreshVersion] = useState(0);
  const [mealLoading, setMealLoading] = useState(true);
  const [listResult, setListResult] = useState<{ category: NoticeCategoryKey; data: Notice[]; error?: boolean } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailResult, setDetailResult] = useState<DetailResult | null>(null);
  const [knownAttachments, setKnownAttachments] = useState<Record<string, NonNullable<Notice["attachments"]>>>({});
  const [pushMessage, setPushMessage] = useState<MessageKey | null>(null);
  const [mobileDetail, setMobileDetail] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [subscribed, setSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const listRequest = useRef<AbortController | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const lastSelectedButton = useRef<HTMLButtonElement | null>(null);
  const currentList = listResult?.category === category ? listResult : null;
  const notices = currentList?.data ?? [];
  const loading = !currentList;
  const listError = currentList?.error ?? false;
  const summary = notices.find((notice) => notice.id === selectedId) ?? null;
  const result = detailResult?.category === category && detailResult?.id === summary?.id ? detailResult : null;
  const selectedNotice = summary ? { ...summary, ...result?.data } : null;

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = `${isMeals ? t.navMeals : noticeCategoryLabels[locale][category]} · ${t.universityName}`;
  }, [locale, category, isMeals, t.navMeals, t.universityName]);

  useEffect(() => {
    if (isMeals) return;
    const controller = new AbortController();
    listRequest.current = controller;
    fetch(`/api/scrape?category=${category}`, { signal: controller.signal }).then(async (response) => {
      const payload = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok || !payload.success || !Array.isArray(payload.data)) throw new Error("Notice list unavailable");
      const latest = payload.latestNotice as Notice | null;
      const data: Notice[] = payload.data.map((notice: Notice) => latest?.id === notice.id ? { ...notice, ...latest } : notice);
      const requestedId = noticeIdFromSearch(window.location.search);
      const linkedNotice = data.find((notice) => notice.id === requestedId);
      setListResult({ category, data });
      setSelectedId((current) => linkedNotice?.id ?? (current && data.some((notice) => notice.id === current) ? current : data[0]?.id ?? null));
      setMobileDetail(!!linkedNotice);
    }).catch((error) => {
      if (!controller.signal.aborted) { console.error("Failed to load notices:", error); setListResult({ category, data: [], error: true }); }
    }).finally(() => {
      if (!controller.signal.aborted) setRefreshing(false);
      if (listRequest.current === controller) listRequest.current = null;
    });
    return () => { controller.abort(); if (listRequest.current === controller) listRequest.current = null; };
  }, [refreshVersion, isMeals, category]);

  useEffect(() => {
    if (isMeals || !summary || summary.content) return;
    const controller = new AbortController();
    const id = summary.id;
    fetch(`/api/scrape/${encodeURIComponent(id)}?category=${category}`, { signal: controller.signal }).then(async (response) => {
      const payload = await response.json();
      if (controller.signal.aborted) return;
      if (response.ok && payload.success && payload.data) {
        setDetailResult({ id, category, data: payload.data });
        if (Array.isArray(payload.data.attachments)) setKnownAttachments((current) => ({ ...current, [`${category}:${id}`]: payload.data.attachments }));
      }
      else setDetailResult({ id, category, error: summary.attachments?.length ? "detailUnavailableAttachments" : "detailUnavailableRetry" });
    }).catch((error) => {
      if (!controller.signal.aborted) {
        console.error("Failed to load notice details:", error);
        setDetailResult({ id, category, error: summary.attachments?.length ? "detailUnavailableAttachments" : "detailUnavailableNetwork" });
      }
    });
    return () => controller.abort();
  }, [summary, isMeals, category]);

  useEffect(() => {
    if (!isMeals && mobileDetail && window.matchMedia("(max-width: 719px)").matches) headingRef.current?.focus();
  }, [mobileDetail, selectedId, isMeals]);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("Notification" in window)) return;
    let active = true;
    if (Notification.permission !== "granted") return;
    restorePushSubscription(navigator.serviceWorker).then((registered) => {
      if (active) setSubscribed(registered);
    }).catch(() => { /* Push can be unavailable while notice reading remains usable. */ });
    return () => { active = false; };
  }, []);

  const subscribe = async () => {
    setPushMessage(null);
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) { setPushMessage("notificationsUnsupported"); return; }
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) { setPushMessage("pushNotConfigured"); return; }
    setPushBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return;
      const registration = await getPushRegistration(navigator.serviceWorker);
      const base64 = vapidKey.replace(/-/g, "+").replace(/_/g, "/");
      const key = Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")), (character) => character.charCodeAt(0));
      const subscription = await registration.pushManager.getSubscription() ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      if (!await savePushSubscription(subscription)) throw new Error("Subscription rejected");
      setSubscribed(true);
    } catch (error) { console.error("Push subscription failed:", error); setPushMessage("pushSubscriptionFailed"); }
    finally { setPushBusy(false); }
  };

  const handleRefresh = () => {
    if (isMeals) { setMealRefreshVersion((version) => version + 1); return; }
    if (listRequest.current) return;
    setRefreshing(true);
    setRefreshVersion((version) => version + 1);
  };

  return (
    <div className="notice-app" lang={locale}>
      <NoticeHeader locale={locale} t={t} refreshing={isMeals ? mealLoading : refreshing || loading} pushBusy={pushBusy} subscribed={subscribed} onLocaleChange={setLocale} onRefresh={handleRefresh} onSubscribe={() => void subscribe()} />
      {pushMessage && <StatusBanner message={t[pushMessage]} t={t} onClose={() => setPushMessage(null)} />}
      <nav className="primary-navigation" aria-label={t.mainNavigation}>
        <Link className="text-action" href={category === "general" ? "/" : `/?category=${category}`} scroll={false} aria-current={!isMeals ? "page" : undefined}><NoticeIcon name="file" />{t.navNotices}</Link>
        <Link className="text-action" href={`/?view=meals&category=${category}`} scroll={false} aria-current={isMeals ? "page" : undefined}><NoticeIcon name="utensils" />{t.navMeals}</Link>
      </nav>
      <main className={`notice-workspace${mobileDetail && selectedNotice ? " is-detail" : ""}`} hidden={isMeals}>
        <NoticeFeed notices={notices.map((notice) => knownAttachments[`${category}:${notice.id}`] ? { ...notice, attachments: knownAttachments[`${category}:${notice.id}`] } : notice)} category={category} locale={locale} selectedId={selectedId} loading={loading} error={listError} t={t} onRefresh={handleRefresh} onCategoryChange={(nextCategory) => {
          setMobileDetail(false);
          lastSelectedButton.current = null;
          router.push(nextCategory === "general" ? "/" : `/?category=${nextCategory}`, { scroll: false });
        }} onSelect={(notice, button) => {
          lastSelectedButton.current = button;
          setSelectedId(notice.id);
          setMobileDetail(true);
          const url = new URL(window.location.href);
          url.searchParams.set("notice", notice.id);
          window.history.replaceState(window.history.state, "", url);
          requestAnimationFrame(() => headingRef.current?.focus());
        }} />
        <NoticeDetail key={selectedId} notice={selectedNotice} loading={!!summary && !summary.content && !result} error={result?.error ?? null} t={t} headingRef={headingRef} onBack={() => {
          setMobileDetail(false);
          const url = new URL(window.location.href);
          url.searchParams.delete("notice");
          window.history.replaceState(window.history.state, "", url);
          requestAnimationFrame(() => (lastSelectedButton.current ?? document.querySelector<HTMLButtonElement>(".notice-row[aria-current]"))?.focus());
        }} />
      </main>
      <MealsView active={isMeals} locale={locale} t={t} refreshVersion={mealRefreshVersion} onRefresh={handleRefresh} onLoadingChange={setMealLoading} />
      <footer className="notice-footer">{t.independentService}</footer>
      <span className="sr-only" role="status">{refreshing && !loading ? t.refreshing : ""}</span>
    </div>
  );
}
