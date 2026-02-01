'use client';

import { useEffect, useState } from 'react';
import { Bell, BellOff, ExternalLink, RefreshCw, GraduationCap, LayoutDashboard, Calendar, Eye, Download, FileText, ChevronRight, Share, CalendarPlus } from 'lucide-react';
import { CalendarUtils } from '@/lib/CalendarUtils';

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
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [todayStr, setTodayStr] = useState('');
  const [showCalendarMenu, setShowCalendarMenu] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>('default');
  const [isSubscribed, setIsSubscribed] = useState(false);

  const fetchNotices = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/scrape');
      const data = await res.json();
      if (data.success) {
        setNotices(data.data);
        setLatestNotice(data.latestNotice);
        // Set selected notice to latest if none selected
        if (!selectedNotice) {
          setSelectedNotice(data.latestNotice);
        }
      }
    } catch (error) {
      console.error('Failed to fetch notices:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleNoticeClick = async (notice: Notice) => {
    // Mobile Check: Open Link Directly if screen width <= 768px
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      window.open(notice.link, '_blank');
      return;
    }

    // If already has content, just switch
    if (notice.content && notice.attachments) {
      setSelectedNotice(notice);
      return;
    }

    // Otherwise fetch the detail
    setLoadingDetail(true);
    try {
      const res = await fetch('/api/scrape');
      const data = await res.json();
      if (data.success) {
        // Find the full notice data
        const fullNotice = data.data.find((n: Notice) => n.id === notice.id);
        if (fullNotice) {
          setSelectedNotice(fullNotice);
        }
      }
    } catch (error) {
      console.error('Failed to fetch notice detail:', error);
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    setMounted(true);
    setTodayStr(new Date().toISOString().split('T')[0]);
    fetchNotices();
  }, []);

  const isToday = (dateStr: string) => {
    if (!todayStr) return false;
    const normalized = dateStr.replace(/\./g, '-');
    return normalized.startsWith(todayStr);
  };

  const newCount = notices.filter(n => isToday(n.date)).length;

  const handleGoogleCalendar = () => {
    if (!latestNotice) return;
    const url = CalendarUtils.generateGoogleCalendarUrl(latestNotice.title, latestNotice.date, latestNotice.link);
    window.open(url, '_blank');
    setShowCalendarMenu(false);
  };

  const handleAppleCalendar = () => {
    if (!latestNotice) return;
    const uri = CalendarUtils.generateIcsDataUri(latestNotice.title, latestNotice.date, latestNotice.link);
    const link = document.createElement('a');
    link.href = uri;
    link.download = `dongguk-notice-${latestNotice.id}.ics`;
    link.click();
    setShowCalendarMenu(false);
  };

  const requestNotificationPermission = async () => {
    if (!('Notification' in window)) {
      alert('이 브라우저는 알림을 지원하지 않습니다.');
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);

      if (permission === 'granted') {
        await subscribeToPush();
      }
    } catch (error) {
      console.error('Notification permission error:', error);
    }
  };

  const subscribeToPush = async () => {
    try {
      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidKey) {
        console.error('VAPID public key not configured');
        alert('푸시 알림 설정이 완료되지 않았습니다. 관리자에게 문의하세요.');
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });

      await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscription.toJSON()),
      });

      setIsSubscribed(true);
    } catch (error) {
      console.error('Push subscription error:', error);
      alert('푸시 알림 구독 중 오류가 발생했습니다.');
    }
  };

  const urlBase64ToUint8Array = (base64String: string) => {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  };

  useEffect(() => {
    if ('Notification' in window) {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  if (!mounted) {
    return <div style={{ background: 'var(--background)', minHeight: '100vh' }} />;
  }

  return (
    <main className="dashboard-container" role="main">
      <div className="dashboard-grid">
        {/* Left Column: Top Widgets + Preview */}
        <div className="left-column">

          {/* Hybrid Top Widgets Row */}
          <section className="top-widgets-row animate-in">
            <div className="widget-banner">
              <div className="banner-chip">Dongguk University</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.2rem' }}>
                <GraduationCap size={24} color="#f38d00" />
                <span style={{ fontSize: '0.9rem', fontWeight: 600, opacity: 0.6, color: 'var(--foreground)' }}>동국대학교</span>
              </div>
              <h1 className="gradient-text" style={{ fontSize: '1.8rem', fontWeight: 800, lineHeight: 1.2 }}>공지사항</h1>
              <p style={{ fontSize: '0.9rem', fontWeight: 500, opacity: 0.7, color: 'var(--secondary)' }}>General Notice</p>
            </div>
            <div className="widget-square">
              <span className="stat-label">전체 공지</span>
              <span className="stat-value">{notices.length}</span>
            </div>
            <div className="widget-square">
              <span className="stat-label">오늘의 소식</span>
              <span className="stat-value" style={{ color: newCount > 0 ? 'var(--system-red)' : 'inherit' }}>{newCount}</span>
            </div>
          </section>

          {/* Main Notice Preview Area */}
          {(selectedNotice || latestNotice) && (
            <section className="animate-in" style={{ animationDelay: '0.2s', flex: 1, display: 'flex', flexDirection: 'column' }}>
              <div className="section-title" style={{ marginTop: '1rem' }}>
                <Eye size={20} color="var(--primary)" />
                <span>{selectedNotice ? '선택한 공지' : '최근 공지 미리보기'}</span>
              </div>

              {loadingDetail ? (
                <div className="glass-card" style={{ padding: '3rem', textAlign: 'center', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <RefreshCw size={32} className="spinning" color="var(--primary)" />
                  <p style={{ marginTop: '1rem', color: 'var(--secondary)' }}>공지 내용을 불러오는 중...</p>
                </div>
              ) : (
                <div className="glass-card" style={{ overflow: 'hidden', flex: 1, display: 'flex', flexDirection: 'column', height: '100%' }}>
                  <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--card-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', fontSize: '0.85rem', color: 'var(--secondary)' }}>
                        <Calendar size={14} />
                        <span>{(selectedNotice || latestNotice)!.date}</span>
                        {isToday((selectedNotice || latestNotice)!.date) && <span className="badge-new">NEW</span>}
                      </div>
                      <h3 style={{ fontSize: '1.4rem', fontWeight: 700, lineHeight: 1.4 }}>{(selectedNotice || latestNotice)!.title}</h3>
                    </div>

                    {/* Calendar Integration Button */}
                    <div style={{ position: 'relative' }}>
                      <button
                        onClick={() => setShowCalendarMenu(!showCalendarMenu)}
                        aria-expanded={showCalendarMenu}
                        aria-controls="calendar-menu"
                        aria-haspopup="menu"
                        style={{
                          background: 'rgba(0, 122, 255, 0.1)',
                          color: 'var(--system-blue)',
                          border: 'none',
                          padding: '0.6rem',
                          borderRadius: '10px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                        title="캘린더에 추가"
                      >
                        <CalendarPlus size={20} />
                      </button>

                      {showCalendarMenu && (
                        <div id="calendar-menu" role="menu" className="glass-card" style={{
                          position: 'absolute',
                          top: '100%',
                          right: 0,
                          marginTop: '0.5rem',
                          width: '180px',
                          zIndex: 10,
                          padding: '0.5rem',
                          boxShadow: '0 8px 24px rgba(0,0,0,0.12)'
                        }}>
                          <button
                            onClick={handleGoogleCalendar}
                            role="menuitem"
                            tabIndex={0}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '0.75rem',
                              background: 'transparent',
                              border: 'none',
                              borderRadius: '8px',
                              cursor: 'pointer',
                              fontSize: '0.85rem',
                              fontWeight: 600,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.5rem'
                            }}
                            className="hover-lift"
                          >
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#4285F4' }}></span>
                            Google 캘린더
                          </button>
                          <button
                            onClick={handleAppleCalendar}
                            role="menuitem"
                            tabIndex={0}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '0.75rem',
                              background: 'transparent',
                              border: 'none',
                              borderRadius: '8px',
                              cursor: 'pointer',
                              fontSize: '0.85rem',
                              fontWeight: 600,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.5rem'
                            }}
                            className="hover-lift"
                          >
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#000' }}></span>
                            Apple 캘린더 (.ics)
                          </button>
                        </div>
                      )} 
                    </div>
                  </div>

                  <div
                    className="preview-content"
                    style={{ flex: 1, padding: '1.5rem' }}
                    dangerouslySetInnerHTML={{ __html: (selectedNotice || latestNotice)!.content || '' }}
                  />

                  {(selectedNotice || latestNotice)!.attachments && (selectedNotice || latestNotice)!.attachments!.length > 0 && (
                    <div style={{ padding: '1.25rem', borderTop: '1px solid var(--card-border)', background: 'rgba(0,0,0,0.01)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', fontSize: '0.9rem', fontWeight: 600 }}>
                        <Download size={16} color="var(--primary)" />
                        <span>첨부파일 ({(selectedNotice || latestNotice)!.attachments!.length})</span>
                      </div>
                      <div>
                        {(selectedNotice || latestNotice)!.attachments!.map((file, idx) => (
                          <a key={idx} href={file.url} download className="attachment-item">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', overflow: 'hidden' }}>
                              <FileText size={18} color="var(--secondary)" />
                              <span style={{ fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{file.name}</span>
                            </div>
                            <ChevronRight size={16} color="var(--secondary)" opacity={0.5} />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  <div style={{ padding: '1.25rem', borderTop: '1px solid var(--card-border)' }}>
                    <a
                      href={(selectedNotice || latestNotice)!.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.5rem',
                        padding: '1rem',
                        borderRadius: '12px',
                        background: 'var(--primary)',
                        color: 'white',
                        fontWeight: 700,
                        fontSize: '1rem',
                        textDecoration: 'none',
                      }}
                    >
                      웹사이트에서 전체 내용 보기
                      <ExternalLink size={16} />
                    </a>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right Column: Agenda List Feed */}
        <aside className="right-column" aria-label="최신 피드">
          <div className="section-title animate-in" style={{ animationDelay: '0.3s', marginTop: 0, justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <LayoutDashboard size={20} color="var(--primary)" />
              <span>최신 피드</span>
            </div>

            {/* Notification Controls in Right Column Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {notificationPermission !== 'granted' && (
                <button
                  onClick={requestNotificationPermission}
                  style={{
                    background: 'rgba(255, 59, 48, 0.1)',
                    color: 'var(--system-red)',
                    border: 'none',
                    padding: '0.4rem 0.6rem',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    fontSize: '0.7rem',
                    fontWeight: 600
                  }}
                  title="알림 받기"
                >
                  <BellOff size={12} />
                  알림
                </button>
              )}
              {notificationPermission === 'granted' && isSubscribed && (
                <div style={{
                  background: 'rgba(52, 199, 89, 0.1)',
                  color: '#34C759',
                  padding: '0.4rem 0.6rem',
                  borderRadius: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  fontSize: '0.7rem',
                  fontWeight: 600
                }}>
                  <Bell size={12} />
                  ON
                </div>
              )}
            </div>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '5rem', opacity: 0.5 }}>
              <RefreshCw size={32} className="spinning" color="var(--primary)" />
              <p style={{ marginTop: '1rem', fontWeight: 600, color: 'var(--secondary)' }}>동국대학교 소식을 가져오는 중...</p>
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
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleNoticeClick(notice);
                    }
                  }}
                  className={`agenda-item animate-in ${selectedNotice?.id === notice.id ? 'active' : ''}`}
                  style={{
                    animationDelay: `${0.4 + index * 0.05}s`,
                  }}
                >
                  <div className="agenda-meta">
                    <time className="agenda-date">{notice.date}</time>
                    {isToday(notice.date) && <span className="badge-new small" aria-hidden>NEW</span>}
                  </div>
                  <h3 className="notice-title" style={{ fontSize: '1rem', lineHeight: '1.3' }}>{notice.title}</h3>
                </div>
              ))}

              <footer style={{ marginTop: '2rem', paddingBottom: '1rem', textAlign: 'center', opacity: 0.6 }}>
                <p style={{ fontSize: '0.7rem', color: 'var(--secondary)', fontWeight: 500 }}>
                  © 2026 Dongguk Notice. Crafted for Premium Mobility.
                </p>
              </footer>
            </div>
          )}
        </div>
      </div>

      <button
        className={`refresh-btn ${refreshing ? 'spinning' : ''}`}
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
    </div>
  );
}
