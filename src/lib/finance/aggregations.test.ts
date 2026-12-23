import { describe, expect, it } from "vitest";
import type { LedgerTransaction } from "@/lib/domain/ledger-transaction";
import { ilsToAgorot } from "@/lib/domain/money";
import {
  computeMonthlyTotals,
  percentChange,
  availableIncomePercent,
} from "@/lib/finance/aggregations";
import { parseIlsInputToAgorot } from "@/lib/money/parse-ils";
import { agorotToChartIls, formatChartYAxisIls } from "@/lib/charts/presentation";

const tx = (
  kind: LedgerTransaction["kind"],
  ils: number,
  date: string,
  categoryId = "c1",
): LedgerTransaction => ({
  kind,
  amountAgorot: ilsToAgorot(ils),
  effectiveDateISO: date,
  categoryId,
});

describe("parseIlsInputToAgorot", () => {
  it("parses integers and decimals", () => {
    const whole = parseIlsInputToAgorot("15000");
    expect(whole.ok).toBe(true);
    if (whole.ok) expect(whole.agorot).toBe(1500000);
    const r = parseIlsInputToAgorot("12.50");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.agorot).toBe(1250);
  });

  it("rejects excess precision", () => {
    const r = parseIlsInputToAgorot("1.234");
    expect(r.ok).toBe(false);
  });
});

describe("computeMonthlyTotals", () => {
  const ledger: LedgerTransaction[] = [
    tx("income", 15000, "2026-12-01"),
    tx("expense", 8500, "2026-12-05"),
    tx("savings", 2000, "2026-12-10"),
    tx("investment", 1500, "2026-12-15"),
  ];

  it("reconciles available cash example", () => {
    const totals = computeMonthlyTotals(ledger, "2026-12");
    expect(totals.income).toBe(1500000);
    expect(totals.expense).toBe(850000);
    expect(totals.availableAgorot).toBe(300000);
    expect(availableIncomePercent(totals.availableAgorot, totals.income)).toBe(20);
  });

  it("handles zero income", () => {
    const totals = computeMonthlyTotals([], "2026-02");
    expect(availableIncomePercent(totals.availableAgorot, totals.income)).toBeNull();
  });

  it("handles negative available", () => {
    const ledger2 = [tx("income", 1000, "2026-12-01"), tx("expense", 2000, "2026-12-02")];
    const totals = computeMonthlyTotals(ledger2, "2026-12");
    expect(totals.availableAgorot).toBeLessThan(0);
  });

  it("CP3.2 example — savings/investments reduce available, not expenses", () => {
    const ledgerCp32: LedgerTransaction[] = [
      tx("income", 10000, "2026-11-01"),
      tx("expense", 2500, "2026-11-03"),
      tx("savings", 1000, "2026-11-05"),
      tx("investment", 500, "2026-11-07"),
    ];
    const totals = computeMonthlyTotals(ledgerCp32, "2026-11");
    expect(totals.income).toBe(1000000);
    expect(totals.expense).toBe(250000);
    expect(totals.savings).toBe(100000);
    expect(totals.investment).toBe(50000);
    expect(totals.availableAgorot).toBe(600000);
  });
});

describe("percentChange", () => {
  it("returns null when previous is zero", () => {
    expect(percentChange(100, 0)).toBeNull();
  });
});

describe("chart presentation", () => {
  it("converts agorot to ils for axes", () => {
    expect(agorotToChartIls(1500000)).toBe(15000);
    expect(formatChartYAxisIls(15000).toLowerCase()).toContain("15");
  });
});