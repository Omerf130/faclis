import { describe, expect, it } from "vitest";
import {
  daysInclusive,
  monthKeysBetween,
  planComparison,
  presetRange,
  resolveReportPeriod,
  validateCustomRange,
  type ResolvedReportPeriod,
} from "@/lib/reports/report-period";

function resolved(period: string, monthKey: string, from?: string, to?: string): ResolvedReportPeriod {
  const res = resolveReportPeriod({ period, from, to, monthKey });
  if (!res.ok) throw new Error(res.errorHe);
  return res.period;
}

describe("calendar-month presets", () => {
  it("anchors rolling ranges to the selected month (December 2026)", () => {
    expect(presetRange("month", "2026-12")).toEqual({ startISO: "2026-12-01", endISO: "2026-12-31" });
    expect(presetRange("quarter", "2026-12")).toEqual({ startISO: "2026-10-01", endISO: "2026-12-31" });
    expect(presetRange("half", "2026-12")).toEqual({ startISO: "2026-07-01", endISO: "2026-12-31" });
    expect(presetRange("year", "2026-12")).toEqual({ startISO: "2026-01-01", endISO: "2026-12-31" });
  });

  it("defaults to six months and is rolling, not a fixed calendar quarter", () => {
    expect(resolved("bogus", "2026-12").kind).toBe("half");
    expect(resolved("", "2026-12").range.startISO).toBe("2026-07-01");
    expect(presetRange("quarter", "2026-11")).toEqual({ startISO: "2026-09-01", endISO: "2026-11-30" });
  });

  it("handles year boundaries and leap years", () => {
    expect(presetRange("month", "2024-02")).toEqual({ startISO: "2024-02-01", endISO: "2024-02-29" });
    expect(presetRange("month", "2025-02").endISO).toBe("2025-02-28");
    expect(presetRange("quarter", "2025-02")).toEqual({ startISO: "2024-12-01", endISO: "2025-02-28" });
    expect(presetRange("year", "2025-03").startISO).toBe("2024-04-01");
    expect(monthKeysBetween("2024-11-15", "2025-02-03")).toEqual(["2024-11", "2024-12", "2025-01", "2025-02"]);
    expect(daysInclusive("2024-02-01", "2024-03-01")).toBe(30);
  });
});

describe("custom ranges", () => {
  it("uses inclusive boundaries", () => {
    expect(validateCustomRange("2026-03-10", "2026-03-10")).toEqual({
      ok: true,
      range: { startISO: "2026-03-10", endISO: "2026-03-10" },
    });
    expect(daysInclusive("2026-03-10", "2026-03-10")).toBe(1);
    const p = resolved("custom", "2026-12", "2026-01-15", "2026-03-02");
    expect(p.monthKeys).toEqual(["2026-01", "2026-02", "2026-03"]);
  });

  it("rejects reversed, malformed and over-long ranges", () => {
    expect(validateCustomRange("2026-03-11", "2026-03-10").ok).toBe(false);
    expect(validateCustomRange("2026-02-30", "2026-03-10").ok).toBe(false);
    expect(validateCustomRange("", "2026-03-10").ok).toBe(false);
    expect(validateCustomRange("2020-01-01", "2024-12-31").ok).toBe(true);
    expect(validateCustomRange("2020-01-01", "2025-01-01").ok).toBe(false);
    expect(validateCustomRange("2024-02-29", "2029-02-27").ok).toBe(true);
    expect(validateCustomRange("2024-02-29", "2029-02-28").ok).toBe(false);
    const res = resolveReportPeriod({ period: "custom", from: "2026-05-01", to: "2026-04-01", monthKey: "2026-12" });
    expect(res.ok).toBe(false);
  });

  it("is independent of the selected reporting month", () => {
    const a = resolved("custom", "2026-12", "2025-06-01", "2025-06-30");
    const b = resolved("custom", "2026-03", "2025-06-01", "2025-06-30");
    expect(a.range).toEqual(b.range);
  });
});

describe("previous-period comparison", () => {
  it("compares completed presets with the preceding same-length calendar months", () => {
    const plan = planComparison(resolved("half", "2026-12"), "2027-01-15");
    expect(plan.isIncomplete).toBe(false);
    expect(plan.previous).toEqual({ startISO: "2026-01-01", endISO: "2026-06-30" });
    const q = planComparison(resolved("quarter", "2026-02"), "2026-06-01");
    expect(q.previous).toEqual({ startISO: "2025-09-01", endISO: "2025-11-30" });
  });

  it("compares custom ranges with the preceding same number of days", () => {
    const plan = planComparison(resolved("custom", "2026-12", "2026-03-01", "2026-03-10"), "2026-12-25");
    expect(plan.previous).toEqual({ startISO: "2026-02-19", endISO: "2026-02-28" });
    expect(daysInclusive(plan.previous!.startISO, plan.previous!.endISO)).toBe(10);
  });

  it("aligns the comparison cutoff when the current month is incomplete", () => {
    const half = planComparison(resolved("half", "2026-12"), "2026-12-25");
    expect(half.isIncomplete).toBe(true);
    expect(half.currentCompared).toEqual({ startISO: "2026-07-01", endISO: "2026-12-25" });
    expect(half.previous).toEqual({ startISO: "2026-01-01", endISO: "2026-06-25" });

    const month = planComparison(resolved("month", "2026-03"), "2026-03-30");
    expect(month.previous).toEqual({ startISO: "2026-02-01", endISO: "2026-02-28" });

    const custom = planComparison(resolved("custom", "2026-12", "2026-12-20", "2026-12-31"), "2026-12-25");
    expect(custom.currentCompared).toEqual({ startISO: "2026-12-20", endISO: "2026-12-25" });
    expect(custom.previous).toEqual({ startISO: "2026-12-08", endISO: "2026-12-13" });
  });

  it("produces no comparison for future-only ranges", () => {
    const plan = planComparison(resolved("month", "2027-02"), "2026-12-25");
    expect(plan.isFutureOnly).toBe(true);
    expect(plan.previous).toBeNull();
    expect(plan.currentCompared).toBeNull();
  });
});