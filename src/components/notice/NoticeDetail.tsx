import { useRef, type RefObject } from "react";
import type { Notice } from "@/lib/NoticeScraper";
import { CalendarUtils } from "@/lib/CalendarUtils";
import type { MessageKey, Messages } from "@/lib/i18n";
import { NoticeIcon } from "./NoticeIcon";
import { attachmentLabel } from "./AttachmentBadge";

type Props = { notice: Notice | null; loading: boolean; error: MessageKey | null; t: Messages; headingRef: RefObject<HTMLHeadingElement | null>; onBack: () => void };

export function NoticeDetail({ notice, loading, error, t, headingRef, onBack }: Props) {
  const calendarRef = useRef<HTMLDetailsElement>(null);
  const attachmentsHeading = useRef<HTMLHeadingElement>(null);
  const jumpToAttachments = () => {
    attachmentsHeading.current?.focus({ preventScroll: true });
    attachmentsHeading.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const closeCalendar = () => { if (calendarRef.current) calendarRef.current.open = false; };
  const addGoogleCalendar = () => {
    if (!notice) return;
    window.open(CalendarUtils.generateGoogleCalendarUrl(notice.title, notice.date, notice.link, t.calendarDateNote), "_blank", "noopener,noreferrer");
    closeCalendar();
  };
  const addAppleCalendar = () => {
    if (!notice) return;
    const link = document.createElement("a");
    link.href = CalendarUtils.generateIcsDataUri(notice.title, notice.date, notice.link, t.calendarDateNote);
    link.download = `dongguk-notice-${notice.id}.ics`;
    link.click();
    closeCalendar();
  };
  return (
    <section className="notice-detail" aria-label={t.selectedNotice} aria-busy={loading}>
      {notice && <article className="detail-content">
        <button className="text-action back-action" onClick={onBack}><NoticeIcon name="back" />{t.backToList}</button>
        <h1 className="detail-title" lang="ko" ref={headingRef} tabIndex={-1}>{notice.title}</h1>
        <div className="detail-metadata">
          <time className="notice-date" lang="ko">{notice.date}</time>
          <div className="detail-actions">
            {!!notice.attachments?.length && <button type="button" className="text-action attachment-action" aria-label={`${t.viewAttachments} · ${attachmentLabel(t, notice.attachments.length)}`} onClick={jumpToAttachments}><NoticeIcon name="attachment" /><span>{attachmentLabel(t, notice.attachments.length)}</span></button>}
            <details className="calendar-menu" ref={calendarRef} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) closeCalendar(); }} onKeyDown={(event) => {
              if (event.key === "Escape") { closeCalendar(); calendarRef.current?.querySelector("summary")?.focus(); }
            }}>
              <summary className="text-action" aria-describedby="calendar-date-note"><NoticeIcon name="calendar" /><span>{t.addToCalendar}</span></summary>
              <div className="calendar-options"><p className="calendar-date-note" id="calendar-date-note">{t.calendarDateNote}</p><button onClick={addGoogleCalendar}>{t.googleCalendar}</button><button onClick={addAppleCalendar}>{t.appleCalendar}</button></div>
            </details>
            <a className="text-action source-action" href={notice.link} target="_blank" rel="noopener noreferrer"><NoticeIcon name="external" /><span>{t.viewOnWebsite}</span></a>
          </div>
        </div>
        <hr />
        <span className="sr-only">{t.originalContentNote}</span>
        {loading ? <p className="notice-status detail-status" role="status">{t.loadingDetail}</p> : <>
          {error && <p className="detail-error" role="alert">{t[error]}</p>}
          {notice.content && <div className="notice-body" lang="ko" dangerouslySetInnerHTML={{ __html: notice.content }} />}
        </>}
        {!!notice.attachments?.length && <>
          <hr /><h2 className="attachments-heading" ref={attachmentsHeading} tabIndex={-1}>{attachmentLabel(t, notice.attachments.length)}</h2>
          <ul className="attachment-list">
            {notice.attachments.map((file) => <li key={file.url}>
              <a className="attachment-row" href={`/api/attachment?url=${encodeURIComponent(file.url)}&name=${encodeURIComponent(file.name)}`} target="_blank" rel="noopener noreferrer" download={file.name}>
                <NoticeIcon name="file" /><span lang="ko">{file.name}</span><NoticeIcon name="download" />
              </a>
            </li>)}
          </ul>
        </>}
      </article>}
    </section>
  );
}
