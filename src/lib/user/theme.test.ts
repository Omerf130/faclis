import { describe, expect, it } from "vitest";
import {
  THEME_BOOT_SCRIPT,
  parseThemePreference,
  resolveThemePreference,
} from "@/lib/user/theme";
import { createThemeSaveQueue } from "@/lib/user/theme-save-queue";
import type { ThemePreference } from "@/lib/user/theme";

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe("theme preference parsing", () => {
  it("accepts only dark and light", () => {
    expect(parseThemePreference("dark")).toBe("dark");
    expect(parseThemePreference("light")).toBe("light");
    for (const bad of ["", "Light", "system", "blue", null, undefined, 1, { $ne: "dark" }]) {
      expect(parseThemePreference(bad)).toBeNull();
    }
  });

  it("resolves missing or invalid stored values to dark", () => {
    expect(resolveThemePreference(undefined)).toBe("dark");
    expect(resolveThemePreference(null)).toBe("dark");
    expect(resolveThemePreference("system")).toBe("dark");
    expect(resolveThemePreference("light")).toBe("light");
  });

  it("boot script never applies a theme on auth pages and never reads the OS preference", () => {
    expect(THEME_BOOT_SCRIPT).toContain('"/login"');
    expect(THEME_BOOT_SCRIPT).toContain('"/register"');
    expect(THEME_BOOT_SCRIPT).not.toContain("prefers-color-scheme");
  });
});

describe("theme save queue (rapid toggles)", () => {
  it("keeps one request in flight and persists only the latest choice", async () => {
    const calls: ThemePreference[] = [];
    const pending: Array<ReturnType<typeof deferred<{ ok: true; theme: ThemePreference }>>> = [];
    const statuses: Array<string | null> = [];
    const queue = createThemeSaveQueue(
      "dark",
      (t) => {
        calls.push(t);
        const d = deferred<{ ok: true; theme: ThemePreference }>();
        pending.push(d);
        return d.promise;
      },
      (s) => statuses.push(s),
    );

    const done = queue.request("light");
    void queue.request("dark");
    void queue.request("light");
    void queue.request("dark");
    expect(calls).toEqual(["light"]);

    pending[0].resolve({ ok: true, theme: "light" });
    await Promise.resolve();
    await Promise.resolve();
    expect(calls).toEqual(["light", "dark"]);
    pending[1].resolve({ ok: true, theme: "dark" });
    await done;

    expect(calls).toEqual(["light", "dark"]);
    expect(statuses.at(-1)).toBeNull();
  });

  it("does not send anything when toggled back to the persisted value before saving", async () => {
    const calls: ThemePreference[] = [];
    const queue = createThemeSaveQueue(
      "dark",
      async (t) => {
        calls.push(t);
        return { ok: true, theme: t };
      },
      () => {},
    );
    await queue.request("dark");
    expect(calls).toEqual([]);
  });

  it("reports failure explicitly and succeeds on retry", async () => {
    let fail = true;
    const statuses: Array<string | null> = [];
    const calls: ThemePreference[] = [];
    const queue = createThemeSaveQueue(
      "dark",
      async (t) => {
        calls.push(t);
        if (fail) throw new Error("network");
        return { ok: true, theme: t };
      },
      (s) => statuses.push(s),
    );
    await queue.request("light");
    expect(statuses.at(-1)).toBe("שמירת ערכת הנושא נכשלה");
    fail = false;
    await queue.retry();
    expect(calls).toEqual(["light", "light"]);
    expect(statuses.at(-1)).toBeNull();
  });

  it("surfaces server-side rejection messages", async () => {
    const statuses: Array<string | null> = [];
    const queue = createThemeSaveQueue(
      "dark",
      async () => ({ ok: false, errorHe: "נדרשת התחברות" }),
      (s) => statuses.push(s),
    );
    await queue.request("light");
    expect(statuses).toEqual(["נדרשת התחברות"]);
  });
});