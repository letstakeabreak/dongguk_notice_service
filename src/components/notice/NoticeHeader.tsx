import { locales, localeNames, type Locale, type Messages } from "@/lib/i18n";
import { NoticeIcon, UniversitySymbol } from "./NoticeIcon";
import { ThemeControl } from "./ThemeControl";

type Props = {
  locale: Locale;
  t: Messages;
  refreshing: boolean;
  pushBusy: boolean;
  subscribed: boolean;
  onLocaleChange: (locale: Locale) => void;
  onRefresh: () => void;
  onSubscribe: () => void;
};

export function NoticeHeader({ locale, t, refreshing, pushBusy, subscribed, onLocaleChange, onRefresh, onSubscribe }: Props) {
  return (
    <header className="notice-header">
      <div className="notice-brand" aria-label={`동국공지 · ${t.universityName}`}>
        <UniversitySymbol /><span className="notice-wordmark" lang="ko">동국<span>공지</span></span>
      </div>
      <nav className="notice-controls" aria-label={t.mainNavigation}>
        <button className={`text-action header-action${refreshing ? " is-refreshing" : ""}`} onClick={onRefresh} disabled={refreshing} aria-label={refreshing ? t.refreshing : t.refresh} title={t.refresh}>
          <NoticeIcon name="refresh" /><span className="header-action-label">{t.refresh}</span>
        </button>
        <button className={`text-action header-action${subscribed ? " is-subscribed" : ""}`} onClick={onSubscribe} disabled={pushBusy || subscribed} aria-busy={pushBusy} aria-label={`${t.generalNotices} · ${subscribed ? `${t.notifications}: ${t.notificationsOn}` : t.enableNotifications}`} title={`${t.generalNotices} · ${subscribed ? t.notificationsOn : t.enableNotifications}`}>
          <span className="notification-icon"><NoticeIcon name="bell" /></span><span className="header-action-label">{subscribed ? t.notificationsOn : t.notifications}</span>
        </button>
        <ThemeControl t={t} />
        <label className="locale-control">
          <NoticeIcon name="globe" />
          <span className="locale-name" lang={locale}>{localeNames[locale]}</span>
          <span className="locale-code" aria-hidden="true">{locale === "zh-CN" ? "中文" : locale.toUpperCase()}</span>
          <NoticeIcon name="chevron" />
          <select aria-label={t.language} value={locale} onChange={(event) => onLocaleChange(event.target.value as Locale)}>
            {locales.map((language) => <option key={language} value={language} lang={language}>{localeNames[language]}</option>)}
          </select>
        </label>
      </nav>
    </header>
  );
}
