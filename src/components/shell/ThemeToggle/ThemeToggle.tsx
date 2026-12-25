"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import styles from "./ThemeToggle.module.scss";

export function ThemeToggle() {
  const { theme, setTheme, saveError, retrySave } = useTheme();
  const isLight = theme === "light";

  return (
    <div className={styles.root}>
      <button
        type="button"
        role="switch"
        aria-checked={isLight}
        aria-label="מצב תצוגה בהיר"
        title={isLight ? "מעבר למצב כהה" : "מעבר למצב בהיר"}
        className={styles.track}
        data-theme-state={theme}
        onClick={() => setTheme(isLight ? "dark" : "light")}
      >
        <span className={styles.thumb} aria-hidden />
        <Moon className={`${styles.icon} ${styles.moon}`} aria-hidden />
        <Sun className={`${styles.icon} ${styles.sun}`} aria-hidden />
      </button>
      {saveError ? (
        <div className={styles.error} role="alert">
          <span>{saveError}. השינוי לא נשמר בחשבון.</span>
          <button type="button" className={styles.retry} onClick={retrySave}>
            נסו שוב
          </button>
        </div>
      ) : null}
    </div>
  );
}