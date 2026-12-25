import { describe, expect, it } from "vitest";
import {
  buildMonthBuckets, categoryPerformance, compareMetric, computeAverages,
  depositHistory, deposits, elapsedExtremes, expenseSources, totalsFromRows, type KindMonthRow,
} from "./report-aggregation";
import { financialInsights, INSIGHT_RULES } from "./report-insights";
import { parseReportTab, planComparison, resolveReportPeriod } from "./report-period";
import type { ReportOverview } from "./report-service";

const row = (kind: KindMonthRow["kind"], amountAgorot: number, monthKey = "2026-03", categoryId = "a"): KindMonthRow =>
  ({ monthKey, categoryId, kind, count: 1, amountAgorot });

function fixture(current: KindMonthRow[], previous: KindMonthRow[] = [], todayISO = "2026-04-01") {
  const resolved = resolveReportPeriod({ period: "quarter", monthKey: "2026-03", from: null, to: null });
  if (!resolved.ok) throw new Error();
  const { period } = resolved;
  const plan = planComparison(period, todayISO);
  const totals = totalsFromRows(current);
  const prior = totalsFromRows(previous);
  const buckets = buildMonthBuckets(period.monthKeys, period.range, current, todayISO);
  const compare = (key: KindMonthRow["kind"] | "balance") => compareMetric(totals[key], prior[key]);
  const overview: ReportOverview = {
    period, todayISO, plan, totals, buckets, averages: computeAverages(buckets, totals), allocation: [],
    comparison: plan.previous && {
      range: plan.previous, hasData: !!previous.length, totals: prior,
      metrics: {
        income: compare("income"), expense: compare("expense"), savings: compare("savings"),
        investment: compare("investment"), balance: compare("balance"),
      },
    },
  };
  const categories = categoryPerformance("expense", current, previous, new Map(), totals.expense);
  const sources = expenseSources(current, totals.expense);
  const insights = () => financialInsights(overview, categories, sources);
  return { overview, categories, sources, insights, ids: () => insights().map((i) => i.id) };
}

describe("report detail metrics", () => {
  it("accepts only known tab ids, rejecting duplicates and object properties", () => {
    expect(parseReportTab("expenses")).toBe("expenses");
    for (const invalid of [null, ["income"], "constructor", "other", "expense"]) {
      expect(parseReportTab(invalid)).toBe("overview");
    }
  });

  it("ranks current totals, includes stopped categories, and ignores deposits in spending", () => {
    const { categories, sources } = fixture([
      { ...row("expense", 101), recurringAgorot: 101 }, row("expense", 99, "2026-02"),
      row("expense", 300, "2026-02", "b"), row("savings", 800), row("investment", 500),
    ], [row("expense", 100), row("expense", 200, "2025-12", "c")]);
    expect(categories.map((c) => [c.categoryId, c.share, c.count, c.comparison.percent])).toEqual([
      ["b", 60, 1, null], ["a", 40, 2, 100], ["c", 0, 0, -100],
    ]);
    expect(sources).toEqual({ recurring: 101, other: 399, recurringShare: 20.2, otherShare: 79.8 });
  });

  it("counts elapsed empty months but not future months in extremes", () => {
    const { overview } = fixture([row("income", 75, "2026-02")], [], "2026-02-14");
    expect(elapsedExtremes(overview.buckets, "income")).toMatchObject({
      highest: { income: 75, status: "current" }, lowest: { income: 0, monthKey: "2026-01" },
    });
  });

  it("keeps running totals separate from the start of the range; no cap or zero denominator", () => {
    const { overview } = fixture([
      row("savings", 111, "2026-01"), row("investment", 55, "2026-02"),
      row("income", 100), row("savings", 60), row("investment", 89),
    ]);
    expect(depositHistory(overview.buckets).map((b) => [b.cumulativeSavings, b.cumulativeInvestment, b.rate]))
      .toEqual([[111, 0, null], [111, 55, null], [171, 144, 149]]);
    expect(deposits(overview.totals)).toEqual({ combined: 315, rate: 315 });
    expect(deposits(overview.buckets[0]).rate).toBeNull();
  });
});

describe("deterministic report insights", () => {
  it("requires both an absolute and an unrounded relative change and aligned comparison dates", () => {
    const prior = [row("income", 100_000)];
    expect(fixture([row("income", 109_999)], prior).ids()).toEqual([]);
    expect(fixture([row("income", 110_000)], prior).ids()).toEqual(["income"]);
    expect(fixture([row("income", 110_001)], [row("income", 100_001)]).ids()).toEqual([]);
    const partial = fixture([row("income", 90_000)], prior, "2026-03-15");
    expect(partial.ids()).toContain("income");
    partial.overview.comparison!.range = { startISO: "2025-10-01", endISO: "2025-12-31" };
    expect(partial.ids()).toEqual([]);
  });

  it("makes no claims from missing data or zero baselines", () => {
    expect(fixture([]).ids()).toEqual([]);
    expect(fixture([row("income", 100_000)], [row("expense", 1)]).ids()).toEqual([]);
    expect(fixture([row("savings", 100_000)]).ids()).toEqual(["deficit"]);
  });

  it("requires three consecutive completed months of material growth", () => {
    const rows = [row("savings", 10_000, "2026-01"), row("savings", 20_000, "2026-02"), row("savings", 30_000)];
    expect(fixture(rows).ids()).toContain("savings");
    expect(fixture(rows, [], "2026-03-30").ids()).not.toContain("savings");
    expect(fixture([rows[0], rows[2]]).ids()).not.toContain("savings");
    expect(fixture([...rows.slice(0, 2), row("savings", 29_999)]).ids()).not.toContain("savings");
  });

  it("checks category, deposit and recurring shares and suppresses tied leaders", () => {
    const current = [row("income", 200_000), row("savings", 10_000), { ...row("expense", 50_000), recurringAgorot: 30_000 },
      row("expense", 50_000, "2026-03", "b")];
    expect(fixture(current, [row("expense", 40_000)]).ids()).toEqual(["expense", "category", "rate", "recurring"]);
    expect(fixture([row("income", 200_001), ...current.slice(1)]).ids()).toEqual(["recurring"]);
  });

  it("only highlights material, repeated overspending and closed positive goals", () => {
    const { overview, categories, sources } = fixture([
      row("income", 500_000), row("savings", 10_000), row("expense", 15_000),
    ]);
    const savings = {
      configured: true, achieved: true, goalAgorot: overview.totals.savings,
      actualAgorot: overview.totals.savings, completionPercent: 100,
    };
    const month = { savings, investment: { ...savings, configured: false } };
    const signals = (completedOver: number, completedExcess: number, periodStatus: "complete" | "partial") =>
      financialInsights(overview, categories, sources, {
        categories: [{ nameHe: "מזון", completedOver, completedExcess }],
        months: [{ ...month, periodStatus }],
      }).map((i) => i.id);
    expect(signals(2, 10_000, "complete")).toEqual(["budget", "savings-goal", "largest"]);
    expect(signals(2, 9_999, "partial")).toEqual(["largest"]);
    expect(signals(1, 10_000, "partial")).toEqual(["largest"]);
  });

  it("prioritizes deficits, avoids duplicates, and limits to five", () => {
    const sample = fixture([
      row("income", 100_000), { ...row("expense", 150_000), recurringAgorot: 120_000 },
      row("expense", 20_000, "2026-03", "b"), row("investment", 25_000),
    ], [row("income", 80_000), row("expense", 90_000)]);
    const ids = sample.ids();
    expect(ids[0]).toBe("deficit");
    expect(ids).toHaveLength(INSIGHT_RULES.limit);
    expect(new Set(ids).size).toBe(5);
    expect(sample.ids()).toEqual(ids);
  });
});
