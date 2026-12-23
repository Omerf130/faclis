import { describe, expect, it } from "vitest";
import {
  validatePassword,
  validatePasswordConfirmation,
  validatePersonName,
  validateUsername,
} from "@/lib/auth/validation";
import { avatarInitials, greetingFirstName } from "@/lib/user/profile";

describe("auth validation", () => {
  it("normalizes and validates usernames", () => {
    expect(validateUsername("  OmerF130  ")).toEqual({
      ok: true,
      username: "omerf130",
    });
    expect(validateUsername("ab").ok).toBe(false);
  });

  it("validates passwords and confirmation", () => {
    expect(validatePassword("short").ok).toBe(false);
    expect(validatePassword("long-enough").ok).toBe(true);
    expect(
      validatePasswordConfirmation("abc", "xyz").ok,
    ).toBe(false);
  });

  it("builds profile display fields", () => {
    expect(
      greetingFirstName({
        firstName: "עומר",
        lastName: "פקליירו",
        username: "omerf130",
      }),
    ).toBe("עומר");
    expect(
      avatarInitials({
        firstName: "עומר",
        lastName: "פקליירו",
        username: "omerf130",
      }),
    ).toBe("עפ");
  });
});

describe("person names", () => {
  it("requires non-empty names", () => {
    expect(validatePersonName("  ", "שם פרטי").ok).toBe(false);
    expect(validatePersonName("דני", "שם פרטי")).toEqual({
      ok: true,
      value: "דני",
    });
  });
});