import type { Messages } from "@/lib/i18n";
import { NoticeIcon } from "./NoticeIcon";

export function attachmentLabel(t: Messages, count: number) {
  return t.attachmentsCount.replace("{count}", String(count));
}

export function AttachmentBadge({ count, t }: { count?: number; t: Messages }) {
  return <span className="attachment-badge" title={count ? attachmentLabel(t, count) : t.attachments}>
    <NoticeIcon name="attachment" size={16} /><span aria-hidden="true">{t.attachmentBadge}{count ? ` ${count}` : ""}</span><span className="sr-only">{count ? attachmentLabel(t, count) : t.attachments}</span>
  </span>;
}
