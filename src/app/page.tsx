"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { Notice } from "@/lib/NoticeScraper";
import { messages, type Locale, type MessageKey } from "@/lib/i18n";
import { NoticeHeader } from "@/components/notice/NoticeHeader";
import { NoticeFeed } from "@/components/notice/NoticeFeed";
import { NoticeDetail } from "@/components/notice/NoticeDetail";
import { getPushRegistration, noticeIdFromSearch, restorePushSubscription, savePushSubscription } from "@/components/notice/notifications";
import { MealsView } from "@/components/meals/MealsView";

type DetailResult = { id: string; data?: Pick<Notice, "content" | "attachments">; error?: MessageKey };

export default function Page() {
  return <Suspense fallback={<div className="notice-app"><p className="notice-status" role="status">{messages.ko.loadingNotices}</p></div>}><Home /></Suspense>;
}

function Home() {
  const isMeals = useSearchParams().get("view") === "meals";
  const [locale, setLocale] = useState<Locale>("ko");
  const t = messages[locale];
  const [mealRefreshVersion, setMealRefreshVersion] = useState(0);
  const [mealLoading, setMealLoading] = useState(true);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailResult, setDetailResult] = useState<DetailResult | null>(null);
  const [mobileDetail, setMobileDetail] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [listError, setListError] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const listRequest = useRef<AbortController | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const lastSelectedButton = useRef<HTMLButtonElement | null>(null);
  const deepLinkHandled = useRef(false);
  const summary = notices.find((notice) => notice.id === selectedId) ?? null;
  const result = detailResult?.id === summary?.id ? detailResult : null;
  const selectedNotice = summary ? { ...summary, ...result?.data } : null;

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = `${isMeals ? t.navMeals : t.noticesHeading} · ${t.universityName}`;
  }, [locale, isMeals, t.navMeals, t.noticesHeading, t.universityName]);

  useEffect(() => {
    if (isMeals) return;
    const controller = new AbortController();
    listRequest.current = controller;
    fetch("/api/scrape", { signal: controller.signal }).then(async (response) => {
      const payload = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok || !payload.success || !Array.isArray(payload.data)) throw new Error("Notice list unavailable");
      const latest = payload.latestNotice as Notice | null;
      const data: Notice[] = payload.data.map((notice: Notice) => latest?.id === notice.id ? { ...notice, ...latest } : notice);
      const requestedId = !deepLinkHandled.current ? noticeIdFromSearch(window.location.search) : null;
      const linkedNotice = data.find((notice) => notice.id === requestedId);
      setNotices(data);
      setSelectedId((current) => linkedNotice?.id ?? (current && data.some((notice) => notice.id === current) ? current : data[0]?.id ?? null));
      if (linkedNotice) setMobileDetail(true);
      deepLinkHandled.current = true;
      if (data.length === 0) setMobileDetail(false);
      setListError(false);
    }).catch((error) => {
      if (!controller.signal.aborted) { console.error("Failed to load notices:", error); setListError(true); }
    }).finally(() => {
      if (!controller.signal.aborted) { setLoading(false); setRefreshing(false); }
      if (listRequest.current === controller) listRequest.current = null;
    });
    return () => { controller.abort(); if (listRequest.current === controller) listRequest.current = null; };
  }, [refreshVersion, isMeals]);

  useEffect(() => {
    if (isMeals || !summary || summary.content) return;
    const controller = new AbortController();
    const id = summary.id;
    fetch(`/api/scrape/${encodeURIComponent(id)}`, { signal: controller.signal }).then(async (response) => {
      const payload = await response.json();
      if (controller.signal.aborted) return;
      if (response.ok && payload.success && payload.data) setDetailResult({ id, data: payload.data });
      else setDetailResult({ id, error: summary.attachments?.length ? "detailUnavailableAttachments" : "detailUnavailableRetry" });
    }).catch((error) => {
      if (!controller.signal.aborted) {
        console.error("Failed to load notice details:", error);
        setDetailResult({ id, error: summary.attachments?.length ? "detailUnavailableAttachments" : "detailUnavailableNetwork" });
      }
    });
    return () => controller.abort();
  }, [summary, isMeals]);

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
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) { alert(t.notificationsUnsupported); return; }
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) { alert(t.pushNotConfigured); return; }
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
    } catch (error) { console.error("Push subscription failed:", error); alert(t.pushSubscriptionFailed); }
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
      <nav className="primary-navigation" aria-label={t.mainNavigation}>
        <Link className="text-action" href="/" scroll={false} aria-current={!isMeals ? "page" : undefined}>{t.navNotices}</Link>
        <Link className="text-action" href="/?view=meals" scroll={false} aria-current={isMeals ? "page" : undefined}>{t.navMeals}</Link>
      </nav>
      <main className={`notice-workspace${mobileDetail && selectedNotice ? " is-detail" : ""}`} hidden={isMeals}>
        <NoticeFeed notices={notices} selectedId={selectedId} loading={loading} error={listError} t={t} onRefresh={handleRefresh} onSelect={(notice, button) => {
          lastSelectedButton.current = button;
          setSelectedId(notice.id);
          setMobileDetail(true);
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
