"use client";

import { useEffect, useState, useRef } from "react";
import {
  Bell,
  BellOff,
  ExternalLink,
  RefreshCw,
  GraduationCap,
  LayoutDashboard,
  Calendar,
  Eye,
  Paperclip,
  FileText,
  ChevronRight,
  Share,
  CalendarPlus,
  Layers,
  Sparkles,
} from "lucide-react";
import { CalendarUtils } from "@/lib/CalendarUtils";

interface Attachment {
  name: string;
  url: string;
}

interface Notice {
  id: string;
  title: string;
  date: string;
  link: string;
  category: string;
  content?: string;
  attachments?: Attachment[];
}

export default function Home() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [latestNotice, setLatestNotice] = useState<Notice | null>(null);
  const [selectedNotice, setSelectedNotice] = useState<Notice | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingNoticeId, setLoadingNoticeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [todayStr, setTodayStr] = useState("");
  const [showCalendarMenu, setShowCalendarMenu] = useState(false);
  const [showAttachmentsMenu, setShowAttachmentsMenu] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermission>("default");
  const [isSubscribed, setIsSubscribed] = useState(false);

  // Refs for UI behavior
  const attachmentsMenuRef = useRef<HTMLDivElement | null>(null);
  const leftHandleRef = useRef<HTMLDivElement | null>(null);
  const leftColumnRef = useRef<HTMLDivElement | null>(null);

  // Ref for right column to detect scroll-to-top for auto-refresh
  const rightColumnRef = useRef<HTMLDivElement | null>(null);
  const lastScrollTopRef = useRef<number>(0);
  const lastAutoRefreshRef = useRef<number>(0);

  // Pull-to-refresh state for left column
  const [pullDistance, setPullDistance] = useState<number>(0);
  const [isPulling, setIsPulling] = useState(false);

  const fetchNotices = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/scrape");
      const data = await res.json();
      if (data.success) {
        setNotices(data.data);
        const latest = data.latestNotice || (data.data && data.data[0]) || null;
        setLatestNotice(latest);
        // Set selected notice to latest if none selected
        if (!selectedNotice && latest) {
          setSelectedNotice(latest);
        }

        // If latest has no content yet, try to fetch detail immediately so preview is populated
        if (latest && !latest.content) {
          (async () => {
            try {
              const det = await fetch(`/api/scrape/${latest.id}`);
              const body = await det.json();
              if (body.success && body.data) {
                const merged = { ...latest, content: body.data.content, attachments: body.data.attachments } as Notice;
                setLatestNotice(merged);
                if (!selectedNotice) setSelectedNotice(merged);
              }
            } catch (e) {
              console.warn('Failed to fetch latest notice detail on load', e);
            }
          })();
        }
      }
    } catch (error) {
      console.error("Failed to fetch notices:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleNoticeClick = async (notice: Notice) => {
    setDetailError(null);
    // Mobile Check: Open Link Directly if screen width <= 768px
    if (typeof window !== "undefined" && window.innerWidth <= 768) {
      window.open(notice.link, "_blank");
      return;
    }

    // If notice already contains content loaded into state, reuse it
    // Note: if only attachments exist (no content), still fetch detail to populate the preview
    if (notice.content) {
      setSelectedNotice(notice);
      return;
    }

    // Otherwise fetch detail from the new detail endpoint
    setLoadingDetail(true);
    setLoadingNoticeId(notice.id);

    try {
      // Primary attempt
      const res = await fetch(`/api/scrape/${notice.id}`);
      const payload = await res.json();
      if (payload.success && payload.data) {
        const detail = payload.data;
        const merged = {
          ...notice,
          content: detail.content,
          attachments: detail.attachments,
        } as Notice;
        // Debug: log content size to help diagnose blank preview
        try {
          console.info(
            "Notice detail loaded",
            notice.id,
            "contentLen=",
            detail.content ? detail.content.length : 0,
          );
        } catch (e) { }
        setSelectedNotice(merged);
        setDetailError(null);
        return;
      }

      // Fallback: sometimes the detail endpoint may fail; try fetching the list and find the notice
      const fallback = await fetch("/api/scrape");
      const listPayload = await fallback.json();
      if (listPayload.success && listPayload.data) {
        const full = listPayload.data.find((n: Notice) => n.id === notice.id);
        if (full) {
          // If full has attachments but not content, try again to fetch content (best-effort)
          try {
            const tryRes = await fetch(`/api/scrape/${notice.id}`);
            const tryPayload = await tryRes.json();
            if (tryPayload.success && tryPayload.data) {
              const merged = {
                ...notice,
                content: tryPayload.data.content,
                attachments: tryPayload.data.attachments,
              } as Notice;
              setSelectedNotice(merged);
              setDetailError(null);
              return;
            }
          } catch (inner) {
            // ignore
          }

          // We have attachments info but not the full content; show attachments menu and ensure preview shows the item
          if (full.attachments && full.attachments.length > 0) {
            try {
              console.info(
                "Falling back to attachments-only display for",
                notice.id,
                "attachments=",
                full.attachments.length,
              );
            } catch (e) { }
            setSelectedNotice({ ...notice, attachments: full.attachments });
            setShowAttachmentsMenu(true);
            setDetailError(
              "상세 내용을 불러오지 못했습니다. 첨부파일은 표시합니다.",
            );
            return;
          }
        }
      }

      setDetailError(
        "상세 내용을 불러오지 못했습니다. 잠시 후 다시 시도하세요.",
      );
      console.error("Detail fetch failed for", notice.id, payload);
    } catch (error) {
      console.error("Failed to fetch notice detail:", error);
      setDetailError(
        "상세 내용을 불러오지 못했습니다. 네트워크 상태를 확인하세요.",
      );
    } finally {
      setLoadingDetail(false);
      setLoadingNoticeId(null);
    }
  };

  useEffect(() => {
    setMounted(true);
    setTodayStr(new Date().toISOString().split("T")[0]);
    fetchNotices();

    // Attach scroll listener for right column to trigger auto-refresh when scrolled to top
    const el = rightColumnRef.current;
    let ticking = false;

    const onScroll = () => {
      if (!el) return;
      const st = el.scrollTop;

      // If user scrolled upwards and reached very top, trigger refresh (rate-limited)
      if (st <= 0 && lastScrollTopRef.current > 0 && !refreshing) {
        const now = Date.now();
        const cooldown = 30 * 1000; // 30 seconds cooldown
        if (now - lastAutoRefreshRef.current > cooldown) {
          lastAutoRefreshRef.current = now;
          setRefreshing(true);
          fetchNotices().finally(() => setRefreshing(false));
        }
      }

      lastScrollTopRef.current = st;
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
        });
      }
    };

    if (el) {
      el.addEventListener("scroll", onScroll, { passive: true });
    }

    return () => {
      if (el) el.removeEventListener("scroll", onScroll as EventListener);
    };
  }, []);

  // Close attachments menu when clicking outside
  useEffect(() => {
    if (!showAttachmentsMenu) return;

    function onDoc(e: MouseEvent) {
      if (
        attachmentsMenuRef.current &&
        !attachmentsMenuRef.current.contains(e.target as Node)
      ) {
        setShowAttachmentsMenu(false);
      }
    }

    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [showAttachmentsMenu]);

  const isToday = (dateStr: string) => {
    if (!todayStr) return false;
    const normalized = dateStr.replace(/\./g, "-");
    return normalized.startsWith(todayStr);
  };

  const newCount = notices.filter((n) => isToday(n.date)).length;

  const handleGoogleCalendar = () => {
    if (!latestNotice) return;
    const url = CalendarUtils.generateGoogleCalendarUrl(
      latestNotice.title,
      latestNotice.date,
      latestNotice.link,
    );
    window.open(url, "_blank");
    setShowCalendarMenu(false);
  };

  const handleAppleCalendar = () => {
    if (!latestNotice) return;
    const uri = CalendarUtils.generateIcsDataUri(
      latestNotice.title,
      latestNotice.date,
      latestNotice.link,
    );
    const link = document.createElement("a");
    link.href = uri;
    link.download = `dongguk-notice-${latestNotice.id}.ics`;
    link.click();
    setShowCalendarMenu(false);
  };

  const requestNotificationPermission = async () => {
    if (!("Notification" in window)) {
      alert("이 브라우저는 알림을 지원하지 않습니다.");
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);

      if (permission === "granted") {
        await subscribeToPush();
      }
    } catch (error) {
      console.error("Notification permission error:", error);
    }
  };

  const subscribeToPush = async () => {
    try {
      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidKey) {
        console.error("VAPID public key not configured");
        alert("푸시 알림 설정이 완료되지 않았습니다. 관리자에게 문의하세요.");
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });

      await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });

      setIsSubscribed(true);
    } catch (error) {
      console.error("Push subscription error:", error);
      alert("푸시 알림 구독 중 오류가 발생했습니다.");
    }
  };

  const urlBase64ToUint8Array = (base64String: string) => {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding)
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  };

  useEffect(() => {
    if ("Notification" in window) {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  if (!mounted) {
    return (
      <div style={{ background: "var(--background)", minHeight: "100vh" }} />
    );
  }

  return (
    <main className="dashboard-container" role="main">


      {/* Global Top Navigation (fixed at page top, HIG) */}
      <section className="top-nav animate-in" role="navigation" aria-label="주요 네비게이션">
        <div className="top-nav-inner">
          <div className="top-nav-left">
            <GraduationCap size={20} color="#f38d00" />
            <div className="title-group">
              <div className="org">동국대학교</div>
              <div className="site-title">공지사항 <span className="subtitle">General Notice</span></div>
            </div>
          </div>

          <div className="top-nav-right" role="region" aria-label="공지 통계">
            <div className="stat-chip" aria-hidden="true">
              <Layers size={16} color="var(--secondary)" />
              <span className="stat-label">전체 공지</span>
              <span className="stat-value">{notices.length}</span>
            </div>
            <div className="stat-chip" aria-hidden="true">
              <Sparkles size={16} color={newCount > 0 ? 'var(--system-red)' : 'var(--primary)'} />
              <span className="stat-label">오늘의 소식</span>
              <span className="stat-value" style={{ color: newCount > 0 ? 'var(--system-red)' : 'var(--primary)' }}>{newCount}</span>
            </div>
          </div>
        </div>
      </section>

      <div className="dashboard-grid">
        {/* Left Column: Top Widgets + Preview */}
        <div className="left-column" ref={leftColumnRef}>
          <div className="left-swipe-handle" ref={leftHandleRef} aria-hidden="true" />

          {/* Pull-to-refresh indicator: visible UI removed, assistive live text kept */}
          <div className="pull-refresh" style={{ height: `${pullDistance}px`, transition: isPulling ? 'none' : 'height 220ms' }}>
            <span className="sr-only" aria-live="polite">{refreshing ? '새로고침 중...' : ''}</span>
          </div>
          {/* duplicate top-nav removed (only page-top nav remains) */}

          {/* Main Notice Preview Area */}
          {(selectedNotice || latestNotice) && (
            <section
              className="animate-in"
              style={{
                animationDelay: "0.2s",
                flex: 1,
                display: "flex",
                flexDirection: "column",
              }}
            >
              <div className="section-title">
                <Eye size={20} color="var(--primary)" />
                <span>
                  {selectedNotice ? "선택한 공지" : "최근 공지 미리보기"}
                </span>
              </div>

              <div
                className="glass-card"
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  height: "100%",
                  position: "relative",
                }}
              >
                <div
                  style={{
                    position: "relative",
                    padding: "1.5rem",
                    borderBottom: "1px solid var(--card-border)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                  }}
                >
                  <div>
                    {/* Title Group */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                      {/* Subtitle (General Notice) - HIG Hierarchy */}
                      <span className="notice-type-badge" style={{ alignSelf: 'flex-start', marginBottom: '0.2rem' }}>일반공지</span>

                      {/* Title 2 (Main Title) */}
                      <h3
                        style={{
                          fontSize: "1.35rem", /* Title 2 approx */
                          fontWeight: 700,
                          lineHeight: 1.3,
                          display: "flex",
                          alignItems: "center",
                          gap: "0.5rem",
                          flexWrap: "wrap",
                        }}
                      >
                        {(selectedNotice || latestNotice)!.title}
                        {isToday((selectedNotice || latestNotice)!.date) && (
                          <span className="badge-new">NEW</span>
                        )}
                      </h3>
                    </div>
                  </div>

                  {/* Header Right: Date + Attachments Trigger */}
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "0.5rem", minWidth: 'fit-content' }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.5rem",
                        fontSize: "0.85rem",
                        color: "var(--secondary)",
                        fontWeight: 500,
                      }}
                    >
                      <Calendar size={14} />
                      <span>{(selectedNotice || latestNotice)!.date}</span>
                    </div>
                    {/* Action Buttons (attachments only, calendar moved to bottom) */}
                    <div
                      style={{
                        position: "relative",
                        display: "flex",
                        gap: "0.5rem",
                        alignItems: "center",
                      }}
                    >
                      {/* Attachments button */}
                      <button
                        onClick={() => {
                          const has = !!(selectedNotice || latestNotice)
                            ?.attachments?.length;
                          if (!has) return;
                          setShowAttachmentsMenu((s) => !s);
                        }}
                        aria-haspopup="menu"
                        aria-expanded={showAttachmentsMenu}
                        aria-controls="attachments-menu"
                        className={`action-btn ${(selectedNotice || latestNotice)?.attachments?.length ? "active" : "disabled"}`}
                        title={
                          (selectedNotice || latestNotice)?.attachments?.length
                            ? "첨부파일 보기"
                            : "첨부파일 없음"
                        }
                      >
                        <Paperclip size={18} />
                      </button>

                      {/* Calendar button REMOVED from top */}

                      {/* Attachments Popup (anchored) */}
                      {showAttachmentsMenu && (
                        <div
                          id="attachments-menu"
                          role="menu"
                          ref={attachmentsMenuRef}
                          className="glass-card attachments-popup"
                          style={{
                            position: "absolute",
                            top: "100%",
                            right: 0,
                            marginTop: "0.5rem",
                            width: "320px",
                            zIndex: 20,
                            padding: "0.5rem",
                            boxShadow: "0 10px 30px rgba(0,0,0,0.12)",
                          }}
                        >
                          {((selectedNotice || latestNotice)?.attachments?.length ||
                            0) > 0 ? (
                            <div className="attachment-list">
                              {(
                                (selectedNotice || latestNotice)!.attachments || []
                              ).map((file, idx) => (
                                <a
                                  key={idx}
                                  href={`/api/attachment?url=${encodeURIComponent(file.url)}&name=${encodeURIComponent(file.name)}`}
                                  role="menuitem"
                                  tabIndex={0}
                                  className="attachment-item"
                                  onClick={() => setShowAttachmentsMenu(false)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: "0.75rem",
                                      overflow: "hidden",
                                    }}
                                  >
                                    <FileText size={18} color="var(--secondary)" />
                                    <span
                                      style={{
                                        fontSize: "0.95rem",
                                        whiteSpace: "nowrap",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                      }}
                                    >
                                      {file.name}
                                    </span>
                                  </div>
                                  <ChevronRight
                                    size={16}
                                    color="var(--secondary)"
                                    opacity={0.5}
                                  />
                                </a>
                              ))}
                            </div>
                          ) : (
                            <div
                              style={{
                                padding: "0.75rem",
                                color: "var(--secondary)",
                              }}
                            >
                              첨부파일이 없습니다.
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Attachments Popup (anchored to header right) */}
                  {showAttachmentsMenu && (
                    <div
                      id="attachments-menu"
                      role="menu"
                      ref={attachmentsMenuRef}
                      className="glass-card attachments-popup"
                      style={{
                        position: "absolute",
                        top: "100%",
                        right: 0,
                        marginTop: "0.5rem",
                        width: "320px",
                        zIndex: 20,
                        padding: "0.5rem",
                        boxShadow: "0 10px 30px rgba(0,0,0,0.12)",
                      }}
                    >
                      {((selectedNotice || latestNotice)?.attachments?.length ||
                        0) > 0 ? (
                        <div className="attachment-list">
                          {(
                            (selectedNotice || latestNotice)!.attachments || []
                          ).map((file, idx) => (
                            <a
                              key={idx}
                              href={`/api/attachment?url=${encodeURIComponent(file.url)}&name=${encodeURIComponent(file.name)}`}
                              role="menuitem"
                              tabIndex={0}
                              className="attachment-item"
                              onClick={() => setShowAttachmentsMenu(false)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "0.75rem",
                                  overflow: "hidden",
                                }}
                              >
                                <FileText size={18} color="var(--secondary)" />
                                <span
                                  style={{
                                    fontSize: "0.95rem",
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                  }}
                                >
                                  {file.name}
                                </span>
                              </div>
                              <ChevronRight
                                size={16}
                                color="var(--secondary)"
                                opacity={0.5}
                              />
                            </a>
                          ))}
                        </div>
                      ) : (
                        <div
                          style={{
                            padding: "0.75rem",
                            color: "var(--secondary)",
                          }}
                        >
                          첨부파일이 없습니다.
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {detailError && (
                  <div
                    role="alert"
                    style={{
                      padding: "0.5rem 1.5rem",
                      color: "var(--system-red)",
                      fontWeight: 700,
                      background: "rgba(255,59,48,0.04)",
                    }}
                  >
                    {detailError}
                  </div>
                )}

                <div
                  className="preview-content"
                  style={{ flex: 1, padding: "1.5rem" }}
                  dangerouslySetInnerHTML={{
                    __html: (selectedNotice || latestNotice)!.content || "",
                  }}
                />

                {(selectedNotice || latestNotice)!.attachments &&
                  (selectedNotice || latestNotice)!.attachments!.length > 0 && (
                    <div
                      style={{
                        padding: "1.25rem",
                        borderTop: "1px solid var(--card-border)",
                        background: "rgba(0,0,0,0.01)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.5rem",
                          marginBottom: "1rem",
                          fontSize: "0.9rem",
                          fontWeight: 600,
                        }}
                      >
                        <Paperclip size={16} color="var(--primary)" />
                        <span>
                          첨부파일 (
                          {
                            (selectedNotice || latestNotice)!.attachments!
                              .length
                          }
                          )
                        </span>
                      </div>
                      <div>
                        {(selectedNotice || latestNotice)!.attachments!.map(
                          (file, idx) => (
                            <a
                              key={idx}
                              href={`/api/attachment?url=${encodeURIComponent(file.url)}&name=${encodeURIComponent(file.name)}`}
                              download={file.name}
                              className="attachment-item"
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "0.75rem",
                                  overflow: "hidden",
                                }}
                              >
                                <FileText size={18} color="var(--secondary)" />
                                <span
                                  style={{
                                    fontSize: "0.9rem",
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                  }}
                                >
                                  {file.name}
                                </span>
                              </div>
                              <ChevronRight
                                size={16}
                                color="var(--secondary)"
                                opacity={0.5}
                              />
                            </a>
                          ),
                        )}
                      </div>
                    </div>
                  )}

                <div
                  style={{
                    padding: "1.25rem",
                    borderTop: "1px solid var(--card-border)",
                    display: "flex",
                    gap: "1rem",
                    alignItems: "center",
                  }}
                >
                  <div style={{ position: 'relative', flex: 1 }}>
                    <button
                      onClick={() => setShowCalendarMenu(!showCalendarMenu)}
                      style={{
                        width: "100%",
                        height: "56px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "0.5rem",
                        padding: "0 1rem",
                        borderRadius: "12px",
                        background: "var(--secondary)",
                        color: "white",
                        fontWeight: 700,
                        fontSize: "0.95rem",
                        border: "none",
                        cursor: "pointer",
                        opacity: 0.9,
                        textAlign: "center",
                        lineHeight: 1.2,
                        wordBreak: "keep-all",
                      }}
                    >
                      <CalendarPlus size={18} style={{ flexShrink: 0 }} />
                      일정 추가하기
                    </button>

                    {/* Calendar Menu (Bottom Positioned) */}
                    {showCalendarMenu && (
                      <div
                        id="calendar-menu-bottom"
                        role="menu"
                        className="glass-card"
                        style={{
                          position: "absolute",
                          bottom: "100%",
                          left: 0,
                          marginBottom: "0.5rem",
                          width: "200px",
                          zIndex: 100,
                          padding: "0.5rem",
                          boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
                        }}
                      >
                        <button
                          onClick={handleGoogleCalendar}
                          role="menuitem"
                          tabIndex={0}
                          style={{
                            width: "100%",
                            textAlign: "left",
                            padding: "0.75rem",
                            background: "transparent",
                            border: "none",
                            borderRadius: "8px",
                            cursor: "pointer",
                            fontSize: "0.85rem",
                            fontWeight: 600,
                            display: "flex",
                            alignItems: "center",
                            gap: "0.5rem",
                          }}
                          className="hover-lift"
                        >
                          <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#4285F4", }} ></span>
                          Google 캘린더
                        </button>
                        <button
                          onClick={handleAppleCalendar}
                          role="menuitem"
                          tabIndex={0}
                          style={{
                            width: "100%",
                            textAlign: "left",
                            padding: "0.75rem",
                            background: "transparent",
                            border: "none",
                            borderRadius: "8px",
                            cursor: "pointer",
                            fontSize: "0.85rem",
                            fontWeight: 600,
                            display: "flex",
                            alignItems: "center",
                            gap: "0.5rem",
                          }}
                          className="hover-lift"
                        >
                          <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#000", }} ></span>
                          Apple 캘린더 (.ics)
                        </button>
                      </div>
                    )}
                  </div>

                  <a
                    href={(selectedNotice || latestNotice)!.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      flex: 1,
                      height: "56px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "0.5rem",
                      padding: "0 1rem",
                      borderRadius: "12px",
                      background: "var(--primary)",
                      color: "white",
                      fontWeight: 700,
                      fontSize: "0.95rem",
                      textDecoration: "none",
                      textAlign: "center",
                      lineHeight: 1.2,
                      wordBreak: "keep-all",
                    }}
                  >
                    홈페이지에서 보기
                    <ExternalLink size={16} style={{ flexShrink: 0 }} />
                  </a>
                </div>

                {loadingDetail && (
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: "rgba(255,255,255,0.7)",
                      zIndex: 30,
                    }}
                  >
                    <div style={{ textAlign: "center" }}>
                      <RefreshCw
                        size={32}
                        className="spinning"
                        color="var(--primary)"
                      />
                      <p
                        style={{
                          marginTop: "0.5rem",
                          color: "var(--secondary)",
                        }}
                      >
                        공지 내용을 불러오는 중...
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Agenda List Feed */}
        <aside
          ref={rightColumnRef}
          className="right-column"
          aria-label="최신 피드"
        >
          <div
            className="section-title animate-in"
            style={{
              animationDelay: "0.3s",
              justifyContent: "space-between",
            }}
          >
            <div
              style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}
            >
              <LayoutDashboard size={20} color="var(--primary)" />
              <span>최신 피드</span>
            </div>

            {/* Notification Controls in Right Column Header */}
            <div
              style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}
            >
              {notificationPermission !== "granted" && (
                <button
                  onClick={requestNotificationPermission}
                  style={{
                    background: "rgba(255, 59, 48, 0.1)",
                    color: "var(--system-red)",
                    border: "none",
                    padding: "0.4rem 0.6rem",
                    borderRadius: "8px",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.3rem",
                    fontSize: "0.7rem",
                    fontWeight: 600,
                  }}
                  title="알림 받기"
                >
                  <BellOff size={12} />
                  알림
                </button>
              )}
              {notificationPermission === "granted" && isSubscribed && (
                <div
                  style={{
                    background: "rgba(52, 199, 89, 0.1)",
                    color: "#34C759",
                    padding: "0.4rem 0.6rem",
                    borderRadius: "8px",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.3rem",
                    fontSize: "0.7rem",
                    fontWeight: 600,
                  }}
                >
                  <Bell size={12} />
                  ON
                </div>
              )}
            </div>
          </div>

          {loading ? (
            <div style={{ textAlign: "center", padding: "5rem", opacity: 0.5 }}>
              <RefreshCw
                size={32}
                className="spinning"
                color="var(--primary)"
              />
              <p
                style={{
                  marginTop: "1rem",
                  fontWeight: 600,
                  color: "var(--secondary)",
                }}
              >
                동국대학교 소식을 가져오는 중...
              </p>
            </div>
          ) : (
            <div className="notice-list" role="list">
              {notices.map((notice, index) => (
                <div
                  key={`${notice.id}-${index}`}
                  role="listitem"
                  tabIndex={0}
                  onClick={() => handleNoticeClick(notice)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleNoticeClick(notice);
                    }
                  }}
                  className={`agenda-item animate-in ${selectedNotice?.id === notice.id ? "active" : ""}`}
                  style={{
                    animationDelay: `${0.4 + index * 0.05}s`,
                  }}
                >
                  <div
                    className="agenda-meta"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.5rem",
                      }}
                    >
                      <time className="agenda-date">{notice.date}</time>
                      {isToday(notice.date) && (
                        <span className="badge-new small">NEW</span>
                      )}
                    </div>

                    {/* Attachment indicator on the right */}
                    <div
                      className={`agenda-attach ${notice.attachments && notice.attachments.length > 0 ? "has" : "none"}`}
                      aria-hidden
                      title={
                        notice.attachments && notice.attachments.length > 0
                          ? `${notice.attachments.length}개의 첨부파일`
                          : "첨부파일 없음"
                      }
                    >
                      <Paperclip size={14} />
                    </div>
                  </div>
                  <h3
                    className="notice-title"
                    style={{ fontSize: "1rem", lineHeight: "1.3" }}
                  >
                    {notice.title}
                  </h3>
                </div>
              ))}

              <footer
                style={{
                  marginTop: "2rem",
                  paddingBottom: "1rem",
                  textAlign: "center",
                  opacity: 0.6,
                }}
              >
                <p
                  style={{
                    fontSize: "0.7rem",
                    color: "var(--secondary)",
                    fontWeight: 500,
                  }}
                >
                  © 2026 Dongguk Notice. Crafted for Premium Mobility.
                </p>
              </footer>
            </div>
          )}
        </aside>
      </div >

      <button
        className={`refresh-btn ${refreshing ? "spinning" : ""}`}
        onClick={fetchNotices}
        disabled={refreshing}
        aria-label="새로고침"
      >
        <RefreshCw size={24} />
      </button>

      <style jsx global>{`
        .hover-lift:hover {
          background: rgba(0, 0, 0, 0.03) !important;
          transform: translateY(-1px);
        }
        @media (prefers-color-scheme: dark) {
          .hover-lift:hover {
            background: rgba(255, 255, 255, 0.05) !important;
          }
        }
      `}</style>
    </main >
  );
}
