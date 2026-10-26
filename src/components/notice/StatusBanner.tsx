import type { Messages } from "@/lib/i18n";
import { NoticeIcon } from "./NoticeIcon";

export function StatusBanner({ message, t, onClose }: { message: string; t: Messages; onClose: () => void }) {
  return <div className="status-banner">
    <NoticeIcon name="warning" /><p role="alert">{message}</p><button type="button" className="text-action status-dismiss" aria-label={t.close} onClick={onClose}><NoticeIcon name="close" /></button>
  </div>;
}
