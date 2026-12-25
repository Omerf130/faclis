export type ThemePreference = "dark" | "light";

export const DEFAULT_THEME: ThemePreference = "dark";

/**
 * Non-sensitive render hint for the current browser session only. It is
 * overwritten on every sign-in, cleared on sign-out, and never read on the
 * login/register pages; MongoDB stays authoritative for the signed-in user.
 */
export const THEME_HINT_COOKIE = "faclis-theme";
export const THEME_HINT_MAX_AGE_SEC = 60 * 60 * 24 * 365;

export function themeHintCookieOptions() {
  return {
    httpOnly: false,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: THEME_HINT_MAX_AGE_SEC,
  };
}

export function parseThemePreference(raw: unknown): ThemePreference | null {
  return raw === "dark" || raw === "light" ? raw : null;
}

export function resolveThemePreference(raw: unknown): ThemePreference {
  return parseThemePreference(raw) ?? DEFAULT_THEME;
}

/** Runs before first paint (inline in <head>) to avoid a wrong-theme flash. */
export const THEME_BOOT_SCRIPT = `(function(){try{var p=location.pathname;if(p==="/login"||p==="/register")return;var m=document.cookie.match(/(?:^|; )${THEME_HINT_COOKIE}=(light|dark)(?:;|$)/);if(m&&m[1]==="light")document.documentElement.setAttribute("data-theme","light");}catch(e){}})();`;