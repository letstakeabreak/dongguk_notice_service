import { useRef } from "react";
import type { Notice } from "@/lib/NoticeScraper";
import { noticeCategoryLabels, type Locale, type Messages } from "@/lib/i18n";
import { NOTICE_CATEGORIES, type NoticeCategoryKey } from "@/lib/notice-categories";
import { NoticeIcon } from "./NoticeIcon";

type Props = { notices: Notice[]; category: NoticeCategoryKey; locale: Locale; selectedId: string | null; loading: boolean; error: boolean; t: Messages; onCategoryChange: (category: NoticeCategoryKey) => void; onSelect: (notice: Notice, button: HTMLButtonElement) => void; onRefresh: () => void };

export function NoticeFeed({ notices, category, locale, selectedId, loading, error, t, onCategoryChange, onSelect, onRefresh }: Props) {
  const scrollTop = useRef(0);
  const lastRefresh = useRef(0);
  return (
    <aside className="notice-feed" aria-label={t.latestFeed} onScroll={(event) => {
      const top = event.currentTarget.scrollTop;
      if (top <= 0 && scrollTop.current > 0 && Date.now() - lastRefresh.current > 30_000) { lastRefresh.current = Date.now(); onRefresh(); }
      scrollTop.current = top;
    }}>
      <div className="feed-heading">
        <h2 className="sr-only">{noticeCategoryLabels[locale][category]}</h2>
        <label className="notice-category-control">
          <span>{noticeCategoryLabels[locale][category]}</span>
          <span className="category-chevron"><NoticeIcon name="chevron" /></span>
          <select aria-label={t.noticeCategory} value={category} onChange={(event) => onCategoryChange(event.target.value as NoticeCategoryKey)}>
            {NOTICE_CATEGORIES.map(({ key }) => <option key={key} value={key}>{noticeCategoryLabels[locale][key]}</option>)}
          </select>
        </label>
      </div>
      {loading ? <p className="notice-status" role="status">{t.loadingNotices}</p> : error ? (
        <div className="notice-status" role="alert"><p>{t.noticesUnavailable}</p><button className="text-action" onClick={onRefresh}>{t.refresh}</button></div>
      ) : notices.length === 0 ? <p className="notice-status" role="status">{t.emptyNotices}</p> : (
        <ul className="notice-list">
          {notices.map((notice) => <li key={notice.id}>
            <button className={`notice-row${selectedId === notice.id ? " is-selected" : ""}`} aria-current={selectedId === notice.id ? "true" : undefined} onClick={(event) => onSelect(notice, event.currentTarget)}>
              <time className="notice-date" lang="ko">{notice.date}</time><span className="notice-row-title" lang="ko">{notice.title}</span>
            </button>
          </li>)}
        </ul>
      )}
    </aside>
  );
}
