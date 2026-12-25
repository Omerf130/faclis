import { describe, expect, it, vi, afterEach } from "vitest";
import { isPwaPublicPath } from "@/lib/pwa/public-routes";
import { isIosDevice, isStandaloneDisplay } from "@/lib/pwa/platform";

describe("PWA public routes", () => {
  it("allows manifest, service worker, offline page and icons without auth", () => {
    expect(isPwaPublicPath("/manifest.webmanifest")).toBe(true);
    expect(isPwaPublicPath("/sw.js")).toBe(true);
    expect(isPwaPublicPath("/offline.html")).toBe(true);
    expect(isPwaPublicPath("/faclis-icons/icon-192.png")).toBe(true);
    expect(isPwaPublicPath("/reports")).toBe(false);
  });
});

describe("standalone detection", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("detects display-mode standalone", () => {
    vi.stubGlobal("window", {
      matchMedia: (q: string) => ({ matches: q.includes("standalone") }),
    });
    vi.stubGlobal("navigator", { standalone: false, userAgent: "" });
    expect(isStandaloneDisplay()).toBe(true);
  });

  it("detects iOS navigator.standalone", () => {
    vi.stubGlobal("window", {
      matchMedia: () => ({ matches: false }),
    });
    vi.stubGlobal("navigator", { standalone: true, userAgent: "iPhone" });
    expect(isStandaloneDisplay()).toBe(true);
    expect(isIosDevice()).toBe(true);
  });
});