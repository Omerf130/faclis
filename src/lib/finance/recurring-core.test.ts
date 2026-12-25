import { describe, expect, it } from "vitest";
import {
  firstOccurrenceOnOrAfter,
  nextOccurrenceAfter,
  occurrencesBetween,
  validateRecurrenceRule,
  type RecurrenceRule,
} from "@/lib/finance/recurring-core";

describe("recurrence calculations", () => {
  it("weekly: selected weekday, never before start", () => {
    // 2026-03-04 is a Wednesday; weekday 0 = Sunday.
    const rule: RecurrenceRule = { frequency: "weekly", startDateISO: "2026-03-04", weekday: 0 };
    expect(firstOccurrenceOnOrAfter(rule, "2026-01-01")).toBe("2026-03-08");
    expect(occurrencesBetween(rule, "2026-03-01", "2026-03-31")).toEqual([
      "2026-03-08",
      "2026-03-15",
      "2026-03-22",
      "2026-03-29",
    ]);
  });

  it("weekly: start date on the selected weekday is the first occurrence", () => {
    const rule: RecurrenceRule = { frequency: "weekly", startDateISO: "2026-03-08", weekday: 0 };
    expect(firstOccurrenceOnOrAfter(rule, "2026-03-08")).toBe("2026-03-08");
  });

  it("monthly: month-end clamping preserves the configured day (Jan 31 → Feb 28 → Mar 31)", () => {
    const rule: RecurrenceRule = { frequency: "monthly", startDateISO: "2026-01-31", dayOfMonth: 31 };
    expect(occurrencesBetween(rule, "2026-01-01", "2026-04-30")).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
    ]);
  });

  it("monthly: a day earlier than the start date moves to the next month", () => {
    const rule: RecurrenceRule = { frequency: "monthly", startDateISO: "2026-01-15", dayOfMonth: 10 };
    expect(firstOccurrenceOnOrAfter(rule, "2026-01-01")).toBe("2026-02-10");
  });

  it("monthly: leap-year February", () => {
    const rule: RecurrenceRule = { frequency: "monthly", startDateISO: "2028-01-30", dayOfMonth: 30 };
    expect(nextOccurrenceAfter(rule, "2028-01-30")).toBe("2028-02-29");
    expect(nextOccurrenceAfter(rule, "2028-02-29")).toBe("2028-03-30");
  });

  it("bimonthly: anchored to the start month", () => {
    const rule: RecurrenceRule = { frequency: "bimonthly", startDateISO: "2026-02-05", dayOfMonth: 5 };
    expect(occurrencesBetween(rule, "2026-01-01", "2026-09-30")).toEqual([
      "2026-02-05",
      "2026-04-05",
      "2026-06-05",
      "2026-08-05",
    ]);
    expect(firstOccurrenceOnOrAfter(rule, "2026-03-01")).toBe("2026-04-05");
  });

  it("bimonthly: month-end clamping keeps the anchored day", () => {
    const rule: RecurrenceRule = { frequency: "bimonthly", startDateISO: "2025-12-31", dayOfMonth: 31 };
    expect(occurrencesBetween(rule, "2025-12-01", "2026-06-30")).toEqual([
      "2025-12-31",
      "2026-02-28",
      "2026-04-30",
      "2026-06-30",
    ]);
  });

  it("yearly: anchored to start month and day, Feb 29 in non-leap years → Feb 28", () => {
    const rule: RecurrenceRule = { frequency: "yearly", startDateISO: "2028-02-29", dayOfMonth: 29 };
    expect(occurrencesBetween(rule, "2028-01-01", "2032-12-31")).toEqual([
      "2028-02-29",
      "2029-02-28",
      "2030-02-28",
      "2031-02-28",
      "2032-02-29",
    ]);
  });

  it("yearly: a day earlier than the start date begins next year", () => {
    const rule: RecurrenceRule = { frequency: "yearly", startDateISO: "2026-06-20", dayOfMonth: 1 };
    expect(firstOccurrenceOnOrAfter(rule, "2026-01-01")).toBe("2027-06-01");
  });

  it("validation", () => {
    expect(validateRecurrenceRule({ frequency: "weekly", startDateISO: "2026-01-01", weekday: 7 }).ok).toBe(false);
    expect(validateRecurrenceRule({ frequency: "monthly", startDateISO: "2026-02-30", dayOfMonth: 1 }).ok).toBe(false);
    expect(validateRecurrenceRule({ frequency: "monthly", startDateISO: "2026-02-01", dayOfMonth: 0 }).ok).toBe(false);
    expect(validateRecurrenceRule({ frequency: "yearly", startDateISO: "2026-02-01", dayOfMonth: 31 }).ok).toBe(true);
  });
});