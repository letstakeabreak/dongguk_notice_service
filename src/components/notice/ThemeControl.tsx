"use client";

import { useEffect, useSyncExternalStore } from "react";
import { SunMoon } from "lucide-react";
import { resolvedTheme, themePreference, THEME_STORAGE_KEY, type ThemePreference } from "@/lib/theme";
import type { Messages } from "@/lib/i18n";

const THEME_EVENT = "dongguk-theme-change";
const currentPreference = () => themePreference(document.documentElement.dataset.themePreference);
const serverPreference = (): ThemePreference => "system";

function applyPreference(preference: ThemePreference) {
  const root = document.documentElement;
  root.dataset.themePreference = preference;
  root.dataset.theme = resolvedTheme(preference, window.matchMedia("(prefers-color-scheme: dark)").matches);
  root.style.colorScheme = root.dataset.theme;
}

function subscribe(listener: () => void) {
  const storage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY || event.key === null) {
      applyPreference(themePreference(event.newValue));
      listener();
    }
  };
  window.addEventListener(THEME_EVENT, listener);
  window.addEventListener("storage", storage);
  return () => { window.removeEventListener(THEME_EVENT, listener); window.removeEventListener("storage", storage); };
}

export function ThemeControl({ t }: { t: Messages }) {
  const preference = useSyncExternalStore(subscribe, currentPreference, serverPreference);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => applyPreference(currentPreference());
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const labels = { system: t.themeSystem, light: t.themeLight, dark: t.themeDark };
  const label = `${t.appearance} · ${labels[preference]}`;
  return <label className="theme-control" title={label}>
    <SunMoon size={20} aria-hidden="true" />
    <select aria-label={label} value={preference} onChange={(event) => {
      const next = themePreference(event.target.value);
      applyPreference(next);
      try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch { /* The current tab still works when storage is unavailable. */ }
      window.dispatchEvent(new Event(THEME_EVENT));
    }}>
      <option value="system">{t.themeSystem}</option><option value="light">{t.themeLight}</option><option value="dark">{t.themeDark}</option>
    </select>
  </label>;
}
