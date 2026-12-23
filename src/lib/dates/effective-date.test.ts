import { describe, expect, it } from "vitest";
import {
  assertEffectiveDateNotFuture,
  isValidEffectiveDateISO,
} from "@/lib/dates/effective-date";

describe("effective date", () => {
  it("validates iso dates", () => {
    expect(isValidEffectiveDateISO("2026-12-31")).toBe(true);
    expect(isValidEffectiveDateISO("2026-02-30")).toBe(false);
  });

  it("rejects future completed dates", () => {
    const now = new Date("2026-12-23T12:00:00Z");
    expect(assertEffectiveDateNotFuture("2026-12-24", now).ok).toBe(false);
    expect(assertEffectiveDateNotFuture("2026-12-23", now).ok).toBe(true);
  });
});