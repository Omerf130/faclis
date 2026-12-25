import mongoose from "mongoose";
import { connectDatabase } from "@/lib/db/connect";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { shiftWeekSunday, weekRangeFromSunday, weekSundayContaining } from "@/lib/dates/israel-week";
import type { Agorot } from "@/lib/domain/money";
import {
  aggregateExpenseOverview,
  computeExpenseCategoryMetrics,
  computeGoalMetrics,
  type ExpenseCategoryMetrics,
  type GoalMetrics,
} from "@/lib/finance/monthly-budget-core";
import { resolveMonthlyPlanHistory } from "@/lib/finance/monthly-budget-service";
import {
  computeWeeklyBudgetMetrics,
  sumAssignedOutgoing,
  type AssignedOutgoing,
} from "@/lib/finance/weekly-budget-core";
import { resolveWeeklyBudgetHistory } from "@/lib/finance/weekly-budget-service";
import type { KindMonthRow } from "@/lib/reports/report-aggregation";
import type { ReportOverview } from "@/lib/reports/report-service";

const ZERO = 0 as Agorot;
const OUTGOING = ["expense", "savings", "investment"];
type Kind = AssignedOutgoing["kind"];
type Plans = Awaited<ReturnType<typeof resolveMonthlyPlanHistory>>;

/** Reuse the exact grouped rows powering report totals, including partial boundaries. */
export async function monthlyBudgetPerformance(
  householdId: string, overview: ReportOverview, rows: KindMonthRow[],
) {
  const months = overview.buckets.filter((b) => b.status !== "future").map((b) => b.monthKey);
  const plans = await resolveMonthlyPlanHistory(householdId, months);
  const actuals = new Map<string, Agorot>();
  for (const row of rows) {
    if (row.kind === "income") continue;
    if (!row.categoryId) throw new Error("Missing category in monthly budget aggregation");
    actuals.set(`${row.monthKey}:${row.categoryId}:${row.kind}`, row.amountAgorot as Agorot);
  }
  return monthlyPerformance(overview, plans, actuals);
}

async function loadWeeklyActuals(householdId: mongoose.Types.ObjectId, sundays: string[], todayISO: string) {
  // A transaction may explicitly belong to a different week than its effective
  // date. Match the selected week IDs just like the budget page, excluding future entries.
  const rows = await TransactionModel.aggregate<{
    _id: { week: string; kind: Kind };
    amount: Agorot;
  }>([
    { $match: {
      householdId,
      weeklyBudgetId: { $in: sundays },
      effectiveDateISO: { $lte: todayISO },
      kind: { $in: OUTGOING },
    } },
    { $group: {
      _id: { week: "$weeklyBudgetId", kind: "$kind" },
      amount: { $sum: "$amountAgorot" },
    } },
  ]);
  const byWeek = new Map<string, AssignedOutgoing[]>();
  for (const { _id, amount } of rows) {
    const items = byWeek.get(_id.week) ?? [];
    items.push({ kind: _id.kind, amountAgorot: amount });
    byWeek.set(_id.week, items);
  }
  return byWeek;
}

function expenseSummary(rows: ExpenseCategoryMetrics[]) {
  const { totalBudgetAgorot, actualInBudgetedAgorot, utilizationPercent } = aggregateExpenseOverview(rows);
  return computeExpenseCategoryMetrics(
    utilizationPercent === null
      ? { configured: false }
      : { configured: true, amountAgorot: totalBudgetAgorot, source: "default" },
    actualInBudgetedAgorot,
  );
}

function goalSummary(goals: Pick<GoalMetrics, "configured" | "goalAgorot" | "actualAgorot" | "achieved">[]) {
  const applicable = goals.filter((g) => g.configured);
  const amountAgorot = applicable.reduce((sum, g) => sum + g.goalAgorot, 0) as Agorot;
  const actual = applicable.reduce((sum, g) => sum + g.actualAgorot, 0) as Agorot;
  const { configured, completionPercent } = computeGoalMetrics(
    applicable.length ? { configured: true, amountAgorot, source: "default" } : { configured: false },
    actual,
  );
  // Deposits beyond one category's goal cannot satisfy another category's goal.
  return {
    configured, goalAgorot: amountAgorot, actualAgorot: actual, completionPercent,
    achieved: configured && applicable.every((goal) => goal.achieved),
  };
}

function completedCounts(rows: { configured: boolean; remainingAgorot: Agorot }[]) {
  const configured = rows.filter((r) => r.configured);
  const over = configured.filter((r) => r.remainingAgorot < 0).length;
  return { over, within: configured.length - over };
}

function monthlyPerformance(overview: ReportOverview, plans: Plans, actuals: Map<string, Agorot>) {
  const byCategory = new Map<string, {
    rows: ExpenseCategoryMetrics[]; completedOver: number; completedExcess: number;
  }>();
  const months = overview.buckets.filter((b) => b.status !== "future").map((bucket) => {
    const { monthKey, label, labelShort } = bucket;
    // Even on its last calendar day a month has not closed yet.
    const status = monthKey === overview.todayISO.slice(0, 7) && bucket.endISO >= overview.todayISO
      ? "current" : bucket.status;
    const expenses: ExpenseCategoryMetrics[] = [];
    const goals: Record<"savings" | "investment", GoalMetrics[]> = { savings: [], investment: [] };
    for (const category of plans) {
      const plan = category.plans.get(monthKey);
      if (!plan?.configured) continue;
      for (const kind of new Set(category.kinds)) {
        if (kind === "income") continue;
        const actual = actuals.get(`${monthKey}:${category.categoryId}:${kind}`) ?? ZERO;
        if (kind === "expense") {
          const metrics = computeExpenseCategoryMetrics(plan, actual);
          expenses.push(metrics);
          const categoryHistory = byCategory.get(category.categoryId) ?? { rows: [], completedOver: 0, completedExcess: 0 };
          categoryHistory.rows.push(metrics);
          if (status === "complete" && metrics.remainingAgorot < 0) {
            categoryHistory.completedOver++;
            categoryHistory.completedExcess -= metrics.remainingAgorot;
          }
          byCategory.set(category.categoryId, categoryHistory);
        } else {
          goals[kind].push(computeGoalMetrics(plan, actual));
        }
      }
    }
    const expense = expenseSummary(expenses);
    return {
      monthKey, label, labelShort, periodStatus: status, ...expense,
      outsideAgorot: (bucket.expense - expense.actualAgorot) as Agorot,
      savings: goalSummary(goals.savings),
      investment: goalSummary(goals.investment),
    };
  });

  const categories = plans.flatMap(({ categoryId, nameHe, archived }) => {
    const history = byCategory.get(categoryId);
    if (!history) return [];
    return [{
      categoryId, nameHe, archived, ...expenseSummary(history.rows),
      applicableMonths: history.rows.length, completedOver: history.completedOver,
      completedExcess: history.completedExcess,
    }];
  }).sort((a, b) => b.actualAgorot - a.actualAgorot || a.nameHe.localeCompare(b.nameHe, "he"));

  const completed = months.filter((m) => m.periodStatus === "complete");
  function goalTotals(kind: "savings" | "investment") {
    const applicable = completed.filter((m) => m[kind].configured);
    const { configured, goalAgorot, actualAgorot, completionPercent } = goalSummary(months.map((m) => m[kind]));
    return {
      configured, goalAgorot, actualAgorot, completionPercent,
      completedMonths: applicable.length,
      achievedMonths: applicable.filter((m) => m[kind].achieved).length,
    };
  }
  return {
    months, categories, ...expenseSummary(months), ...completedCounts(completed),
    outsideAgorot: months.reduce((sum, m) => sum + m.outsideAgorot, 0) as Agorot,
    savings: goalTotals("savings"), investment: goalTotals("investment"),
  };
}

function weeklyPerformance(
  overview: ReportOverview,
  budgets: Awaited<ReturnType<typeof resolveWeeklyBudgetHistory>>,
  assigned: Map<string, AssignedOutgoing[]>,
) {
  const range = overview.period.range;
  const currentSunday = weekSundayContaining(overview.todayISO);
  const weeks = Array.from(budgets, ([sunday, budget]) => {
    const { startISO, endISO } = weekRangeFromSunday(sunday);
    const items = assigned.get(sunday) ?? [];
    const metrics = computeWeeklyBudgetMetrics(budget, items);
    return {
      startISO, endISO,
      current: sunday === currentSunday,
      boundary: startISO < range.startISO || endISO > range.endISO,
      ...metrics,
      assignedAgorot: metrics.configured ? metrics.consumedAgorot : sumAssignedOutgoing(items).total,
    };
  });
  const completed = weeks.filter((w) => !w.current && !w.boundary);
  const configured = completed.filter((w) => w.configured);
  const budgetAgorot = configured.reduce((sum, w) => sum + w.budgetAgorot, 0) as Agorot;
  const totals = computeWeeklyBudgetMetrics(
    configured.length ? { configured: true, budgetAgorot, source: "default" } : { configured: false },
    configured.flatMap((w) => assigned.get(w.startISO) ?? []),
  );
  return {
    ...totals, ...completedCounts(completed), completed,
    incomplete: weeks.filter((w) => w.boundary || w.current),
  };
}

export type BudgetReport = {
  monthly: ReturnType<typeof monthlyPerformance>;
  weekly: ReturnType<typeof weeklyPerformance>;
};

export async function buildBudgetReport(
  householdId: string, overview: ReportOverview, rows: KindMonthRow[],
): Promise<BudgetReport> {
  const range = overview.plan.currentCompared;
  if (!range) {
    return {
      monthly: monthlyPerformance(overview, [], new Map()),
      weekly: weeklyPerformance(overview, new Map(), new Map()),
    };
  }
  const sundays: string[] = [];
  for (let day = weekSundayContaining(range.startISO); day <= range.endISO; day = shiftWeekSunday(day, 1)) {
    sundays.push(day);
  }
  await connectDatabase();
  const household = new mongoose.Types.ObjectId(householdId);
  const [monthly, weeklyPlans, assigned] = await Promise.all([
    monthlyBudgetPerformance(householdId, overview, rows),
    resolveWeeklyBudgetHistory(householdId, sundays),
    loadWeeklyActuals(household, sundays, overview.todayISO),
  ]);
  return {
    monthly,
    weekly: weeklyPerformance(overview, weeklyPlans, assigned),
  };
}
