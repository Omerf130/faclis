import type { Agorot } from "@/lib/domain/money";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import { percentChange } from "@/lib/finance/aggregations";
import { formatReportingMonthLabel, parseReportingMonthKey } from "@/lib/dates/reporting-month";
import { monthKeyToLabelShort } from "@/lib/finance/month-key";
import {
  monthEndISO,
  monthStartISO,
  type DateRange,
} from "@/lib/reports/report-period";

/** One aggregated row from the database: sum and count per month and kind. */
export type KindMonthRow = {
  monthKey: string;
  kind: TransactionKind;
  amountAgorot: number;
  count: number;
  /** Populated only for kinds needed by the active report. */
  categoryId?: string;
  recurringAgorot?: number;
};

export type ReportTotals = {
  income: Agorot;
  expense: Agorot;
  savings: Agorot;
  investment: Agorot;
  /** expense + savings + investment */
  outgoing: Agorot;
  /** income − outgoing (not a bank balance) */
  balance: Agorot;
  transactionCount: number;
};

export type BucketStatus = "complete" | "partial" | "current" | "future";

export type ReportMonthBucket = ReportTotals & {
  monthKey: string;
  label: string;
  labelShort: string;
  /** Portion of the month covered by the report range. */
  startISO: string;
  endISO: string;
  status: BucketStatus;
};

export type MetricKey = "income" | "expense" | "savings" | "investment";

export type ReportAverages = {
  /** Elapsed buckets (non-future), including empty months. */
  elapsedMonths: number;
  includesPartialMonth: boolean;
  values: Record<MetricKey, Agorot> | null;
};

export type ComparisonState = "change" | "no-change" | "new-activity" | "stopped";

export type MetricComparison = {
  current: Agorot;
  previous: Agorot;
  difference: Agorot;
  /** null when the previous value is zero. */
  percent: number | null;
  state: ComparisonState;
};

export type AllocationMonth = {
  monthKey: string;
  labelShort: string;
  income: Agorot;
  expense: Agorot;
  savings: Agorot;
  investment: Agorot;
  outgoing: Agorot;
} & (
  | {
      state: "allocated" | "deficit";
      /** Percent of income, one decimal, never capped. */
      expensePct: number;
      savingsPct: number;
      investmentPct: number;
      remainingPct: number;
      outgoingPct: number;
      deficit: Agorot;
    }
  | { state: "no-income" | "empty" }
);

const ZERO = 0 as Agorot;

export function emptyTotals(): ReportTotals {
  return {
    income: ZERO,
    expense: ZERO,
    savings: ZERO,
    investment: ZERO,
    outgoing: ZERO,
    balance: ZERO,
    transactionCount: 0,
  };
}

/** Same semantics as computeMonthlyTotals: available = income − expense − savings − investment. */
export function totalsFromRows(rows: Pick<KindMonthRow, "kind" | "amountAgorot" | "count">[]): ReportTotals {
  const sums: Record<TransactionKind, number> = { income: 0, expense: 0, savings: 0, investment: 0 };
  let count = 0;
  for (const row of rows) {
    sums[row.kind] += row.amountAgorot;
    count += row.count;
  }
  const outgoing = sums.expense + sums.savings + sums.investment;
  return {
    income: sums.income as Agorot,
    expense: sums.expense as Agorot,
    savings: sums.savings as Agorot,
    investment: sums.investment as Agorot,
    outgoing: outgoing as Agorot,
    balance: (sums.income - outgoing) as Agorot,
    transactionCount: count,
  };
}

function bucketStatus(
  monthKey: string,
  bucket: DateRange,
  todayISO: string,
): BucketStatus {
  if (bucket.startISO > todayISO) return "future";
  if (bucket.endISO > todayISO) return "current";
  if (bucket.startISO > monthStartISO(monthKey) || bucket.endISO < monthEndISO(monthKey)) {
    return "partial";
  }
  return "complete";
}

/** One zero-filled bucket per month intersecting the range, oldest first. */
export function buildMonthBuckets(
  monthKeys: string[],
  range: DateRange,
  rows: KindMonthRow[],
  todayISO: string,
): ReportMonthBucket[] {
  const spansYears = monthKeys.length > 0 && monthKeys[0].slice(0, 4) !== monthKeys[monthKeys.length - 1].slice(0, 4);
  return monthKeys.map((monthKey) => {
    const startISO = monthStartISO(monthKey) < range.startISO ? range.startISO : monthStartISO(monthKey);
    const endISO = monthEndISO(monthKey) > range.endISO ? range.endISO : monthEndISO(monthKey);
    const parsed = parseReportingMonthKey(monthKey);
    const short = monthKeyToLabelShort(monthKey);
    return {
      ...totalsFromRows(rows.filter((r) => r.monthKey === monthKey)),
      monthKey,
      label: parsed ? formatReportingMonthLabel(parsed) : monthKey,
      labelShort: spansYears ? `${short} ${monthKey.slice(2, 4)}` : short,
      startISO,
      endISO,
      status: bucketStatus(monthKey, { startISO, endISO }, todayISO),
    };
  });
}

/** Averages over elapsed months (empty months count, wholly future months do not). */
export function computeAverages(buckets: ReportMonthBucket[], totals: ReportTotals): ReportAverages {
  const elapsed = buckets.filter((b) => b.status !== "future");
  const includesPartialMonth = elapsed.some((b) => b.status === "current" || b.status === "partial");
  if (elapsed.length === 0) {
    return { elapsedMonths: 0, includesPartialMonth: false, values: null };
  }
  const avg = (v: number) => Math.round(v / elapsed.length) as Agorot;
  return {
    elapsedMonths: elapsed.length,
    includesPartialMonth,
    values: {
      income: avg(totals.income),
      expense: avg(totals.expense),
      savings: avg(totals.savings),
      investment: avg(totals.investment),
    },
  };
}

export function compareMetric(current: number, previous: number): MetricComparison {
  const difference = (current - previous) as Agorot;
  let state: ComparisonState = "change";
  if (current === previous) state = "no-change";
  else if (previous === 0) state = "new-activity";
  else if (current === 0) state = "stopped";
  return {
    current: current as Agorot,
    previous: previous as Agorot,
    difference,
    percent: percentChange(current, previous),
    state,
  };
}

function pct(part: number, whole: number): number {
  return Math.round((part / whole) * 1000) / 10;
}

export function sharePercent(amount: number, total: number): number | null {
  return total === 0 ? null : pct(amount, total);
}

export type ReportCategory = {
  categoryId: string;
  nameHe: string;
  iconKey: string;
  archived: boolean;
};

export type CategoryPerformance = ReportCategory & {
  count: number;
  share: number | null;
  comparison: MetricComparison;
};

/** Include categories that disappeared since the comparison period. */
export function categoryPerformance(
  kind: TransactionKind,
  current: KindMonthRow[],
  previous: KindMonthRow[],
  categories: Map<string, ReportCategory>,
  total: number,
): CategoryPerformance[] {
  const byId = new Map<string, { amount: number; count: number; previous: number }>();
  for (const [period, rows] of [["current", current], ["previous", previous]] as const) {
    for (const row of rows) {
      if (row.kind !== kind || !row.categoryId) continue;
      const sums = byId.get(row.categoryId) ?? { amount: 0, count: 0, previous: 0 };
      if (period === "current") {
        sums.amount += row.amountAgorot;
        sums.count += row.count;
      } else {
        sums.previous += row.amountAgorot;
      }
      byId.set(row.categoryId, sums);
    }
  }
  return Array.from(byId, ([categoryId, sums]) => ({
    ...(categories.get(categoryId) ?? {
      categoryId, nameHe: "קטגוריה לא זמינה", iconKey: "circle", archived: false,
    }),
    count: sums.count,
    share: sharePercent(sums.amount, total),
    comparison: compareMetric(sums.amount, sums.previous),
  })).sort((a, b) =>
    b.comparison.current - a.comparison.current ||
    b.comparison.previous - a.comparison.previous ||
    a.nameHe.localeCompare(b.nameHe, "he") || a.categoryId.localeCompare(b.categoryId),
  );
}

export function expenseSources(rows: KindMonthRow[], total: number) {
  const recurring = rows.reduce((sum, r) =>
    r.kind === "expense" ? sum + (r.recurringAgorot ?? 0) : sum, 0);
  return {
    recurring, other: total - recurring,
    recurringShare: sharePercent(recurring, total),
    otherShare: sharePercent(total - recurring, total),
  };
}

export function elapsedExtremes(buckets: ReportMonthBucket[], kind: "income" | "expense") {
  const elapsed = buckets.filter((b) => b.status !== "future");
  if (!elapsed.length) return null;
  return {
    highest: elapsed.reduce((a, b) => b[kind] > a[kind] ? b : a),
    lowest: elapsed.reduce((a, b) => b[kind] < a[kind] ? b : a),
  };
}

export function deposits(totals: Pick<ReportTotals, "income" | "savings" | "investment">) {
  const combined = (totals.savings + totals.investment) as Agorot;
  return { combined, rate: sharePercent(combined, totals.income) };
}

export function depositHistory(buckets: ReportMonthBucket[]) {
  let savings = 0;
  let investment = 0;
  return buckets.filter((b) => b.status !== "future").map((b) => {
    savings += b.savings;
    investment += b.investment;
    return {
      label: b.labelShort, partial: b.status !== "complete",
      savings: b.savings, investment: b.investment,
      cumulativeSavings: savings, cumulativeInvestment: investment,
      savingsRate: sharePercent(b.savings, b.income),
      investmentRate: sharePercent(b.investment, b.income),
      rate: deposits(b).rate,
    };
  });
}

/** Share of each month's income; overspending is kept above 100% rather than normalized. */
export function allocationForBucket(b: ReportMonthBucket): AllocationMonth {
  const base = {
    monthKey: b.monthKey,
    labelShort: b.labelShort,
    income: b.income,
    expense: b.expense,
    savings: b.savings,
    investment: b.investment,
    outgoing: b.outgoing,
  };
  if (b.income === 0) {
    return { ...base, state: b.outgoing === 0 ? "empty" : "no-income" };
  }
  const remaining = Math.max(b.income - b.outgoing, 0);
  const deficit = Math.max(b.outgoing - b.income, 0) as Agorot;
  return {
    ...base,
    state: deficit > 0 ? "deficit" : "allocated",
    expensePct: pct(b.expense, b.income),
    savingsPct: pct(b.savings, b.income),
    investmentPct: pct(b.investment, b.income),
    remainingPct: pct(remaining, b.income),
    outgoingPct: pct(b.outgoing, b.income),
    deficit,
  };
}