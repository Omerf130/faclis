"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { setThemePreferenceAction } from "@/app/actions/theme";
import {
  DEFAULT_THEME,
  THEME_HINT_COOKIE,
  THEME_HINT_MAX_AGE_SEC,
  type ThemePreference,
} from "@/lib/user/theme";
import { createThemeSaveQueue } from "@/lib/user/theme-save-queue";

const THEME_COLOR: Record<ThemePreference, string> = {
  dark: "#080D18",
  light: "#F3F5F9",
};

type ThemeContextValue = {
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  saveError: string | null;
  retrySave: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyThemeToDocument(theme: ThemePreference) {
  const root = document.documentElement;
  if (theme === "light") root.setAttribute("data-theme", "light");
  else root.removeAttribute("data-theme");
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((meta) => meta.setAttribute("content", THEME_COLOR[theme]));
}

function writeThemeHint(theme: ThemePreference) {
  const secure = window.location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${THEME_HINT_COOKIE}=${theme}; path=/; max-age=${THEME_HINT_MAX_AGE_SEC}; samesite=lax${secure}`;
}

export function ThemeProvider({
  initialTheme,
  children,
}: {
  initialTheme: ThemePreference;
  children: ReactNode;
}) {
  const [theme, setThemeState] = useState<ThemePreference>(initialTheme);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [queue] = useState(() =>
    createThemeSaveQueue(initialTheme, setThemePreferenceAction, setSaveError),
  );

  useLayoutEffect(() => {
    applyThemeToDocument(theme);
    writeThemeHint(theme);
  }, [theme]);

  useLayoutEffect(() => () => applyThemeToDocument(DEFAULT_THEME), []);

  const setTheme = useCallback(
    (next: ThemePreference) => {
      setThemeState(next);
      void queue.request(next);
    },
    [queue],
  );

  const retrySave = useCallback(() => {
    void queue.retry();
  }, [queue]);

  const value = useMemo(
    () => ({ theme, setTheme, saveError, retrySave }),
    [theme, setTheme, saveError, retrySave],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}

/** Charts may render outside the authenticated shell; they fall back to dark. */
export function useOptionalTheme(): ThemePreference {
  return useContext(ThemeContext)?.theme ?? DEFAULT_THEME;
}