import { describe, expect, it } from "vitest";
import { mobileNavDrawerMotion } from "@/components/shell/MobileNav/mobile-nav-motion";

describe("mobileNavDrawerMotion", () => {
  it("disables slide and spring transitions when reduced motion is preferred", () => {
    const motion = mobileNavDrawerMotion(true);
    expect(motion.overlay).toEqual({ duration: 0 });
    expect(motion.drawer).toEqual({ duration: 0 });
    expect(motion.drawerInitial).toEqual({ x: 0 });
    expect(motion.drawerExit).toEqual({ x: 0 });
  });

  it("keeps overlay fade and drawer spring for default motion preference", () => {
    const motion = mobileNavDrawerMotion(false);
    expect(motion.overlay).toEqual({ duration: 0.18 });
    expect(motion.drawer).toMatchObject({ type: "spring", stiffness: 420, damping: 38 });
    expect(motion.drawerInitial).toEqual({ x: "100%" });
    expect(motion.drawerExit).toEqual({ x: "100%" });
  });
});