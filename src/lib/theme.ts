export type ThemePreference = "system" | "light" | "dark";
export const THEME_STORAGE_KEY = "dongguk-notice:theme";

export function themePreference(value: string | null | undefined): ThemePreference {
  return value === "light" || value === "dark" ? value : "system";
}

export function resolvedTheme(preference: ThemePreference, systemDark: boolean): "light" | "dark" {
  return preference === "system" ? systemDark ? "dark" : "light" : preference;
}

// Apply before first paint; the select hydrates from these same root attributes.
export const THEME_INITIALIZER = `(function(){var preference="system";try{var saved=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(saved==="light"||saved==="dark")preference=saved;}catch{}var theme=preference==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):preference;document.documentElement.dataset.themePreference=preference;document.documentElement.dataset.theme=theme;document.documentElement.style.colorScheme=theme;})();`;
