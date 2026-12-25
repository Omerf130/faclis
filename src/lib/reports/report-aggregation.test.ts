import { describe, expect, it } from "vitest";
import type { Agorot } from "@/lib/domain/money";
import type { LedgerTransaction } from "@/lib/domain/ledger-transaction";
import { computeMonthlyTotals } from "@/lib/finance/aggregations";
import {
  allocationForBucket,
  buildMonthBuckets,
  compareMetric,
  computeAverages,
  totalsFromRows,
  type KindMonthRow,
} from "@/lib/reports/report-aggregation";
import { comparisonText, comparisonTone } from "@/lib/reports/report-format";
import { monthKeysBetween } from "@/lib/reports/report-period";

const row = (monthKey: string, kind: KindMonthRow["kind"], amountAgorot: number, count = 1): KindMonthRow => ({
  monthKey,
  kind,
  amountAgorot,
  count,
});

describe("totals", () => {
  it("sums integer agorot and matches the dashboard's monthly semantics", () => {
    const ledger: LedgerTransaction[] = [
      { kind: "income", amountAgorot: 1000001 as Agorot, effectiveDateISO: "2026-05-01", categoryId: "c" },
      { kind: "expense", amountAgorot: 33333 as Agorot, effectiveDateISO: "2026-05-02", categoryId: "c" },
      { kind: "expense", amountAgorot: 1 as Agorot, effectiveDateISO: "2026-05-03", categoryId: "c" },
      { kind: "savings", amountAgorot: 20000 as Agorot, effectiveDateISO: "2026-05-04", categoryId: "c" },
      { kind: "investment", amountAgorot: 15099 as Agorot, effectiveDateISO: "2026-05-05", categoryId: "c" },
    ];
    const t = totalsFromRows([
      row("2026-05", "income", 1000001),
      row("2026-05", "expense", 33334, 2),
      row("2026-05", "savings", 20000),
      row("2026-05", "investment", 15099),
    ]);
    const legacy = computeMonthlyTotals(ledger, "2026-05");
    expect(t.income).toBe(legacy.income);
    expect(t.expense).toBe(legacy.expense);
    expect(t.balance).toBe(legacy.availableAgorot);
    expect(Number.isInteger(t.balance)).toBe(true);
    expect(t.transactionCount).toBe(5);
  });

  it("keeps savings and investments out of consumer expenses but in outgoing", () => {
    const t = totalsFromRows([row("2026-05", "expense", 500), row("2026-05", "savings", 300), row("2026-05", "investment", 200)]);
    expect(t.expense).toBe(500);
    expect(t.outgoing).toBe(1000);
  });

  it("allows negative balances", () => {
    const t = totalsFromRows([row("2026-05", "income", 1000), row("2026-05", "expense", 1500)]);
    expect(t.balance).toBe(-500);
  });
});

describe("monthly buckets", () => {
  it("zero-fills empty months and marks partial, current and future months", () => {
    const range = { startISO: "2026-10-15", endISO: "2027-01-31" };
    const buckets = buildMonthBuckets(
      monthKeysBetween(range.startISO, range.endISO),
      range,
      [row("2026-10", "income", 5000), row("2026-12", "expense", 700)],
      "2026-12-25",
    );
    expect(buckets.map((b) => b.monthKey)).toEqual(["2026-10", "2026-11", "2026-12", "2027-01"]);
    expect(buckets.map((b) => b.status)).toEqual(["partial", "complete", "current", "future"]);
    expect(buckets[1]).toMatchObject({ income: 0, expense: 0, balance: 0, transactionCount: 0 });
    expect(buckets[0].startISO).toBe("2026-10-15");
    expect(buckets[2].balance).toBe(-700);
  });

  it("averages over elapsed months including empty ones, excluding wholly future months", () => {
    const range = { startISO: "2026-10-01", endISO: "2027-01-31" };
    const rows = [row("2026-10", "income", 9000)];
    const buckets = buildMonthBuckets(monthKeysBetween(range.startISO, range.endISO), range, rows, "2026-12-25");
    const avg = computeAverages(buckets, totalsFromRows(rows));
    expect(avg.elapsedMonths).toBe(3);
    expect(avg.includesPartialMonth).toBe(true);
    expect(avg.values?.income).toBe(3000);
  });

  it("returns no average for future-only ranges", () => {
    const range = { startISO: "2027-02-01", endISO: "2027-03-31" };
    const buckets = buildMonthBuckets(monthKeysBetween(range.startISO, range.endISO), range, [], "2026-12-25");
    expect(buckets.every((b) => b.status === "future")).toBe(true);
    expect(computeAverages(buckets, totalsFromRows([])).values).toBeNull();
  });
});

describe("income allocation", () => {
  const bucket = (income: number, expense: number, savings = 0, investment = 0) =>
    buildMonthBuckets(
      ["2026-05"],
      { startISO: "2026-05-01", endISO: "2026-05-31" },
      [
        row("2026-05", "income", income),
        row("2026-05", "expense", expense),
        row("2026-05", "savings", savings),
        row("2026-05", "investment", investment),
      ].filter((r) => r.amountAgorot > 0),
      "2026-12-25",
    )[0];

  it("splits income into expenses, savings, investments and the remainder", () => {
    const a = allocationForBucket(bucket(10000, 5000, 2000, 1000));
    expect(a.state).toBe("allocated");
    if (a.state !== "allocated") throw new Error();
    expect([a.expensePct, a.savingsPct, a.investmentPct, a.remainingPct]).toEqual([50, 20, 10, 20]);
  });

  it("keeps real percentages above 100% when overspending", () => {
    const a = allocationForBucket(bucket(10000, 12000, 3000));
    expect(a.state).toBe("deficit");
    if (a.state !== "deficit") throw new Error();
    expect(a.outgoingPct).toBe(150);
    expect(a.expensePct).toBe(120);
    expect(a.remainingPct).toBe(0);
    expect(a.deficit).toBe(5000);
  });

  it("does not divide by zero when there is no income", () => {
    const a = allocationForBucket(bucket(0, 4000, 1000));
    expect(a.state).toBe("no-income");
    expect(a.outgoing).toBe(5000);
    expect(allocationForBucket(bucket(0, 0)).state).toBe("empty");
  });
});

describe("comparisons", () => {
  it("handles zero baselines without infinite percentages", () => {
    const fresh = compareMetric(5000, 0);
    expect(fresh.state).toBe("new-activity");
    expect(fresh.percent).toBeNull();
    expect(comparisonText(fresh)).not.toMatch(/Infinity|NaN/);

    const none = compareMetric(0, 0);
    expect(none.state).toBe("no-change");
    expect(comparisonText(none)).toContain("ללא שינוי");

    const change = compareMetric(15000, 10000);
    expect(change).toMatchObject({ difference: 5000, percent: 50, state: "change" });
  });

  it("does not judge higher savings or investments as negative", () => {
    expect(comparisonTone("savings", compareMetric(2000, 1000))).toBe("neutral");
    expect(comparisonTone("investment", compareMetric(0, 1000))).toBe("neutral");
    expect(comparisonTone("expense", compareMetric(2000, 1000))).toBe("negative");
    expect(comparisonTone("income", compareMetric(2000, 1000))).toBe("positive");
  });
});