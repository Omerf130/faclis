import type { ThemePreference } from "@/lib/user/theme";

type SaveResult = { ok: true; theme: ThemePreference } | { ok: false; errorHe: string };

export type ThemeSaveQueue = {
  request: (theme: ThemePreference) => Promise<void>;
  retry: () => Promise<void>;
};

/**
 * Serializes saves: one request in flight, and after each one only the latest
 * requested theme is sent, so an older choice can never land after a newer one.
 */
export function createThemeSaveQueue(
  initialPersisted: ThemePreference,
  save: (theme: ThemePreference) => Promise<SaveResult>,
  onStatus: (errorHe: string | null) => void,
): ThemeSaveQueue {
  let desired = initialPersisted;
  let persisted = initialPersisted;
  let running: Promise<void> | null = null;

  async function drain() {
    while (desired !== persisted) {
      const target = desired;
      let failure: string | null = null;
      try {
        const res = await save(target);
        if (res.ok) persisted = res.theme;
        else failure = res.errorHe;
      } catch {
        failure = "שמירת ערכת הנושא נכשלה";
      }
      if (failure) {
        onStatus(failure);
        return;
      }
    }
    onStatus(null);
  }

  function flush(): Promise<void> {
    if (!running) {
      running = drain().finally(() => {
        running = null;
      });
    }
    return running;
  }

  return {
    request(theme) {
      desired = theme;
      return flush();
    },
    retry: flush,
  };
}