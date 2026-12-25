import mongoose from "mongoose";
import { connectDatabase } from "@/lib/db/connect";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { CategoryModel } from "@/lib/db/models/Category";
import { RecurringTransactionModel } from "@/lib/db/models/RecurringTransaction";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import { processDueRecurringOccurrences } from "@/lib/finance/recurring-service";
import {
  allocationForBucket,
  buildMonthBuckets,
  categoryPerformance,
  compareMetric,
  computeAverages,
  emptyTotals,
  expenseSources,
  totalsFromRows,
  type AllocationMonth,
  type CategoryPerformance,
  type ReportCategory,
  type KindMonthRow,
  type MetricComparison,
  type MetricKey,
  type ReportAverages,
  type ReportMonthBucket,
  type ReportTotals,
} from "@/lib/reports/report-aggregation";
import {
  planComparison,
  type ComparisonPlan,
  type DateRange,
  type ReportTab,
  type ResolvedReportPeriod,
} from "@/lib/reports/report-period";
import { buildBudgetReport, monthlyBudgetPerformance, type BudgetReport } from "./budget-report";
import { financialInsights, INSIGHT_RULES, type Insight } from "./report-insights";

export type RecurringSyncStatus = "ok" | "backlog" | "failed";

export type ReportComparison = {
  range: DateRange;
  /** False when the comparison range has no transactions at all. */
  hasData: boolean;
  totals: ReportTotals;
  metrics: Record<MetricKey | "balance", MetricComparison>;
};

export type ReportOverview = {
  period: ResolvedReportPeriod;
  todayISO: string;
  plan: ComparisonPlan;
  totals: ReportTotals;
  buckets: ReportMonthBucket[];
  averages: ReportAverages;
  comparison: ReportComparison | null;
  /** Elapsed months only. */
  allocation: AllocationMonth[];
};

/**
 * Runs the existing bounded, idempotent recurring pass, then reports whether
 * due occurrences remain so the page never presents partial data as current.
 */
export async function syncRecurringForReport(
  householdId: string,
  todayISO: string,
): Promise<RecurringSyncStatus> {
  try {
    await processDueRecurringOccurrences(householdId, todayISO);
    const remaining = await RecurringTransactionModel.exists({
      householdId: new mongoose.Types.ObjectId(householdId),
      status: "active",
      nextOccurrenceDateISO: { $lte: todayISO },
    });
    return remaining ? "backlog" : "ok";
  } catch (error) {
    console.error("[reports] recurring processing failed", error);
    return "failed";
  }
}

/** One pass per range. Only split kinds needed for the selected tab by category. */
export async function aggregateKindMonthRows(
  householdId: string,
  range: DateRange,
  categoryKinds: TransactionKind[] = [],
  classifyExpenses = false,
): Promise<KindMonthRow[]> {
  await connectDatabase();
  const rows = await TransactionModel.aggregate<{
    _id: { m: string; k: TransactionKind; category?: mongoose.Types.ObjectId };
    amount: number;
    count: number;
    recurring?: number;
  }>([
    {
      $match: {
        householdId: new mongoose.Types.ObjectId(householdId),
        effectiveDateISO: { $gte: range.startISO, $lte: range.endISO },
      },
    },
    {
      $group: {
        _id: {
          m: { $substrBytes: ["$effectiveDateISO", 0, 7] }, k: "$kind",
          ...(categoryKinds.length ? {
            category: { $cond: [{ $in: ["$kind", categoryKinds] }, "$categoryId", null] },
          } : {}),
        },
        amount: { $sum: "$amountAgorot" },
        count: { $sum: 1 },
        ...(classifyExpenses ? {
          recurring: { $sum: { $cond: [
            { $and: [
              { $eq: ["$kind", "expense"] },
              { $eq: [{ $type: "$recurringOccurrenceId" }, "objectId"] },
            ] },
            "$amountAgorot", 0,
          ] } },
        } : {}),
      },
    },
  ]);
  return rows.map((r) => ({
    monthKey: r._id.m,
    kind: r._id.k,
    amountAgorot: r.amount,
    count: r.count,
    ...(r._id.category ? { categoryId: String(r._id.category) } : {}),
    ...(r.recurring ? { recurringAgorot: r.recurring } : {}),
  }));
}

export async function buildReportOverview(
  householdId: string,
  period: ResolvedReportPeriod,
  todayISO: string,
): Promise<ReportOverview> {
  return (await loadReportRows(householdId, period, todayISO, [])).overview;
}

async function loadReportRows(
  householdId: string,
  period: ResolvedReportPeriod,
  todayISO: string,
  categoryKinds: TransactionKind[],
  previousKinds = categoryKinds,
  classifyExpenses = false,
) {
  const plan = planComparison(period, todayISO);

  const [currentRows, previousRows] = plan.isFutureOnly
    ? [[], []]
    : await Promise.all([
        aggregateKindMonthRows(householdId, plan.currentCompared!, categoryKinds, classifyExpenses),
        aggregateKindMonthRows(householdId, plan.previous!, previousKinds),
      ]);

  const totals = plan.isFutureOnly ? emptyTotals() : totalsFromRows(currentRows);
  const buckets = buildMonthBuckets(period.monthKeys, period.range, currentRows, todayISO);

  let comparison: ReportComparison | null = null;
  if (plan.previous) {
    const prev = totalsFromRows(previousRows);
    comparison = {
      range: plan.previous,
      hasData: prev.transactionCount > 0,
      totals: prev,
      metrics: {
        income: compareMetric(totals.income, prev.income),
        expense: compareMetric(totals.expense, prev.expense),
        savings: compareMetric(totals.savings, prev.savings),
        investment: compareMetric(totals.investment, prev.investment),
        balance: compareMetric(totals.balance, prev.balance),
      },
    };
  }

  const overview: ReportOverview = {
    period,
    todayISO,
    plan,
    totals,
    buckets,
    averages: computeAverages(buckets, totals),
    comparison,
    allocation: buckets.filter((b) => b.status !== "future").map(allocationForBucket),
  };
  return { overview, currentRows, previousRows };
}

export type ReportDetails =
  | { tab: "overview"; insights: Insight[] }
  | { tab: "income"; categories: CategoryPerformance[] }
  | { tab: "expenses"; categories: CategoryPerformance[]; sources: ReturnType<typeof expenseSources> }
  | { tab: "savings"; savings: CategoryPerformance[]; investment: CategoryPerformance[] }
  | { tab: "budgets"; report: BudgetReport };

const CURRENT_KINDS: Record<ReportTab, TransactionKind[]> = {
  overview: ["expense", "savings", "investment"], income: ["income"], expenses: ["expense"],
  savings: ["savings", "investment"], budgets: ["expense", "savings", "investment"],
};

export async function buildReportData(
  householdId: string,
  period: ResolvedReportPeriod,
  todayISO: string,
  tab: ReportTab,
): Promise<{ overview: ReportOverview; details: ReportDetails | null }> {
  const { overview, currentRows, previousRows } = await loadReportRows(
    householdId, period, todayISO, CURRENT_KINDS[tab],
    tab === "overview" ? ["expense"] : tab === "budgets" ? [] : CURRENT_KINDS[tab],
    tab === "overview" || tab === "expenses",
  );
  if (overview.plan.isFutureOnly) return { overview, details: null };
  if (tab === "budgets") {
    return { overview, details: { tab, report: await buildBudgetReport(householdId, overview, currentRows) } };
  }

  // Include archived categories and previous-only activity, never join by name.
  const ids = new Set<string>();
  for (const row of [...currentRows, ...previousRows]) {
    if (row.categoryId && (tab !== "overview" || row.kind === "expense")) ids.add(row.categoryId);
  }
  const categories = new Map<string, ReportCategory>();
  if (ids.size) {
    const docs = await CategoryModel.find({ householdId, _id: { $in: [...ids] } })
      .select("nameHe iconKey archived").lean();
    for (const c of docs) {
      const categoryId = String(c._id);
      categories.set(categoryId, { categoryId, nameHe: c.nameHe, iconKey: c.iconKey, archived: c.archived });
    }
  }
  const breakdown = (kind: TransactionKind) =>
    categoryPerformance(kind, currentRows, previousRows, categories, overview.totals[kind]);
  if (tab === "income") return { overview, details: { tab, categories: breakdown("income") } };
  if (tab === "savings") {
    return { overview, details: { tab, savings: breakdown("savings"), investment: breakdown("investment") } };
  }
  const expenses = breakdown("expense");
  const sources = expenseSources(currentRows, overview.totals.expense);
  if (tab === "expenses") return { overview, details: { tab, categories: expenses, sources } };
  const completed = overview.buckets.filter((b) => b.status === "complete" && b.endISO < todayISO);
  const needsPlans = completed.some((b) => b.savings || b.investment) ||
    completed.filter((b) => b.expense).length >= INSIGHT_RULES.repeatedOverspendingMonths;
  const monthly = needsPlans
    ? await monthlyBudgetPerformance(householdId, { ...overview, buckets: completed }, currentRows)
    : undefined;
  return { overview, details: { tab, insights: financialInsights(overview, expenses, sources, monthly) } };
}