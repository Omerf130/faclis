import mongoose from "mongoose";
import { connectDatabase } from "@/lib/db/connect";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { CategoryModel } from "@/lib/db/models/Category";
import { MonthlyCategoryPlanDefaultModel } from "@/lib/db/models/MonthlyCategoryPlanDefault";
import { MonthlyCategoryPlanOverrideModel } from "@/lib/db/models/MonthlyCategoryPlanOverride";
import { MonthlyBudgetSummaryDismissalModel } from "@/lib/db/models/MonthlyBudgetSummaryDismissal";
import {
  formatReportingMonthLabel,
  getCurrentReportingMonth,
  parseReportingMonthKey,
} from "@/lib/dates/reporting-month";
import { israelCalendarDateISO } from "@/lib/dates/israel-week";
import type { Agorot } from "@/lib/domain/money";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import { shiftMonthKey } from "@/lib/finance/month-key";
import {
  aggregateExpenseOverview,
  computeExpenseCategoryMetrics,
  computeGoalMetrics,
  type ExpenseBudgetStatus,
  type ExpenseCategoryMetrics,
  type GoalMetrics,
  type ResolvedMonthlyPlan,
} from "@/lib/finance/monthly-budget-core";

export type CategoryPlanRow = {
  categoryId: string;
  nameHe: string;
  iconKey: string;
  color: string;
  archived: boolean;
  hasOverride: boolean;
  resolved: ResolvedMonthlyPlan & { hasOverride?: boolean };
  metrics: ExpenseCategoryMetrics;
};

export type GoalPlanRow = {
  categoryId: string;
  nameHe: string;
  iconKey: string;
  color: string;
  archived: boolean;
  hasOverride: boolean;
  resolved: ResolvedMonthlyPlan;
  metrics: GoalMetrics;
};

export type MonthlyBudgetSnapshot = {
  monthKey: string;
  monthLabelHe: string;
  expenseOverview: ReturnType<typeof aggregateExpenseOverview> & {
    unbudgetedExpenseAgorot: Agorot;
    overallStatus: ExpenseBudgetStatus | "none";
  };
  expenseCategories: CategoryPlanRow[];
  savingsGoals: GoalPlanRow[];
  investmentGoals: GoalPlanRow[];
  hasAnyConfiguration: boolean;
};

export type PreviousMonthBudgetSummary = {
  sourceMonthKey: string;
  monthLabelHe: string;
  withinCount: number;
  approachingOrUtilizedCount: number;
  exceededCount: number;
  savingsCompletedCount: number;
  investmentCompletedCount: number;
} | null;

function hid(householdId: string) {
  return new mongoose.Types.ObjectId(householdId);
}

export function isValidMonthKey(key: string): boolean {
  return parseReportingMonthKey(key) !== null;
}

type PlanValue = { enabled: boolean; amountAgorot: number };

function resolvePlan(
  override?: PlanValue | null,
  fallback?: PlanValue | null,
): ResolvedMonthlyPlan & { hasOverride: boolean } {
  const value = override ?? fallback;
  if (!value?.enabled) return { configured: false, hasOverride: !!override };
  return {
    configured: true,
    amountAgorot: value.amountAgorot as Agorot,
    source: override ? "override" : "default",
    hasOverride: !!override,
  };
}

export async function resolveMonthlyCategoryPlan(
  householdId: string,
  categoryId: string,
  monthKey: string,
): Promise<ResolvedMonthlyPlan & { hasOverride: boolean }> {
  await connectDatabase();
  const override = await MonthlyCategoryPlanOverrideModel.findOne({
    householdId: hid(householdId),
    categoryId: new mongoose.Types.ObjectId(categoryId),
    monthKey,
  }).lean();
  if (override) return resolvePlan(override);

  const def = await MonthlyCategoryPlanDefaultModel.findOne({
    householdId: hid(householdId),
    categoryId: new mongoose.Types.ObjectId(categoryId),
    effectiveFromMonthKey: { $lte: monthKey },
  })
    .sort({ effectiveFromMonthKey: -1 })
    .lean();

  return resolvePlan(null, def);
}

/** Resolve consecutive, ascending months in bulk, including archived categories. */
export async function resolveMonthlyPlanHistory(householdId: string, months: string[]) {
  if (!months.length) return [];
  await connectDatabase();
  const household = hid(householdId);
  const [defaults, overrides] = await Promise.all([
    MonthlyCategoryPlanDefaultModel.aggregate<PlanValue & {
      _id: { category: mongoose.Types.ObjectId; month: string };
    }>([
      { $match: { householdId: household, effectiveFromMonthKey: { $lte: months.at(-1) } } },
      { $sort: { categoryId: 1, effectiveFromMonthKey: -1 } },
      // Collapse all earlier changes into one opening value per category.
      { $group: {
        _id: { category: "$categoryId", month: { $max: ["$effectiveFromMonthKey", months[0]] } },
        enabled: { $first: "$enabled" },
        amountAgorot: { $first: "$amountAgorot" },
      } },
    ]),
    MonthlyCategoryPlanOverrideModel.find({ householdId: household, monthKey: { $in: months } })
      .select("categoryId monthKey enabled amountAgorot").lean(),
  ]);
  const changes = new Map(defaults.map((d) => [`${d._id.category}:${d._id.month}`, d]));
  const exceptions = new Map(overrides.map((o) => [`${o.categoryId}:${o.monthKey}`, o]));
  const ids = new Set([
    ...defaults.map((d) => String(d._id.category)),
    ...overrides.map((o) => String(o.categoryId)),
  ]);
  const categories = await CategoryModel.find({ householdId: household, _id: { $in: [...ids] } })
    .select("nameHe archived kinds").lean();

  return categories.map((category) => {
    const categoryId = String(category._id);
    const plans = new Map<string, ResolvedMonthlyPlan>();
    let fallback: PlanValue | undefined;
    for (const month of months) {
      const key = `${categoryId}:${month}`;
      fallback = changes.get(key) ?? fallback;
      const resolved = resolvePlan(exceptions.get(key), fallback);
      if (resolved.configured) plans.set(month, resolved);
    }
    return { categoryId, nameHe: category.nameHe, archived: category.archived, kinds: category.kinds, plans };
  });
}

async function sumByCategoryMonth(
  householdId: string,
  monthKey: string,
  kind: TransactionKind,
): Promise<Map<string, Agorot>> {
  const start = `${monthKey}-01`;
  const parsed = parseReportingMonthKey(monthKey);
  if (!parsed) return new Map();
  const lastDay = new Date(Date.UTC(parsed.year, parsed.month, 0)).getUTCDate();
  const end = `${monthKey}-${String(lastDay).padStart(2, "0")}`;

  const docs = await TransactionModel.find({
    householdId: hid(householdId),
    kind,
    effectiveDateISO: { $gte: start, $lte: end },
  }).lean();

  const map = new Map<string, Agorot>();
  for (const d of docs) {
    const id = String(d.categoryId);
    const prev = map.get(id) ?? (0 as Agorot);
    map.set(id, (prev + d.amountAgorot) as Agorot);
  }
  return map;
}

function overallExpenseStatus(
  overview: ReturnType<typeof aggregateExpenseOverview>,
): ExpenseBudgetStatus | "none" {
  if (overview.totalBudgetAgorot === 0 && overview.actualInBudgetedAgorot === 0) {
    return "none";
  }
  const u = overview.utilizationPercent;
  if (u === null) return "none";
  if (u > 100) return "exceeded";
  if (u === 100) return "utilized";
  if (u >= 85) return "approaching";
  return "within";
}

export async function buildMonthlyBudgetSnapshot(
  householdId: string,
  monthKey: string,
): Promise<MonthlyBudgetSnapshot> {
  if (!isValidMonthKey(monthKey)) {
    throw new Error("חודש לא תקין");
  }
  await connectDatabase();

  const categories = await CategoryModel.find({
    householdId: hid(householdId),
  }).lean();

  const expenseByCat = await sumByCategoryMonth(householdId, monthKey, "expense");
  const savingsByCat = await sumByCategoryMonth(householdId, monthKey, "savings");
  const investByCat = await sumByCategoryMonth(householdId, monthKey, "investment");

  const expenseCategories: CategoryPlanRow[] = [];
  const savingsGoals: GoalPlanRow[] = [];
  const investmentGoals: GoalPlanRow[] = [];

  let configuredExpenseCount = 0;

  for (const cat of categories) {
    const catId = String(cat._id);
    const kinds = cat.kinds as TransactionKind[];

    if (kinds.includes("expense")) {
      const resolved = await resolveMonthlyCategoryPlan(householdId, catId, monthKey);
      const actual = expenseByCat.get(catId) ?? (0 as Agorot);
      const metrics = computeExpenseCategoryMetrics(resolved, actual);
      if (resolved.configured) configuredExpenseCount++;
      expenseCategories.push({
        categoryId: catId,
        nameHe: cat.nameHe,
        iconKey: cat.iconKey,
        color: cat.color,
        archived: cat.archived,
        hasOverride: resolved.hasOverride,
        resolved,
        metrics,
      });
    }

    if (kinds.includes("savings")) {
      const resolved = await resolveMonthlyCategoryPlan(householdId, catId, monthKey);
      if (resolved.configured) {
        const actual = savingsByCat.get(catId) ?? (0 as Agorot);
        savingsGoals.push({
          categoryId: catId,
          nameHe: cat.nameHe,
          iconKey: cat.iconKey,
          color: cat.color,
          archived: cat.archived,
          hasOverride: resolved.hasOverride,
          resolved,
          metrics: computeGoalMetrics(resolved, actual),
        });
      }
    }

    if (kinds.includes("investment")) {
      const resolved = await resolveMonthlyCategoryPlan(householdId, catId, monthKey);
      if (resolved.configured) {
        const actual = investByCat.get(catId) ?? (0 as Agorot);
        investmentGoals.push({
          categoryId: catId,
          nameHe: cat.nameHe,
          iconKey: cat.iconKey,
          color: cat.color,
          archived: cat.archived,
          hasOverride: resolved.hasOverride,
          resolved,
          metrics: computeGoalMetrics(resolved, actual),
        });
      }
    }
  }

  const configuredRows = expenseCategories
    .map((c) => c.metrics)
    .filter((m) => m.configured);
  const overview = aggregateExpenseOverview(configuredRows);

  const budgetedIds = new Set(
    expenseCategories.filter((c) => c.resolved.configured).map((c) => c.categoryId),
  );
  let unbudgetedExpense = 0;
  for (const [catId, amt] of expenseByCat) {
    if (!budgetedIds.has(catId)) unbudgetedExpense += amt;
  }

  expenseCategories.sort((a, b) => {
    const ac = a.resolved.configured ? 0 : 1;
    const bc = b.resolved.configured ? 0 : 1;
    if (ac !== bc) return ac - bc;
    return a.nameHe.localeCompare(b.nameHe, "he");
  });

  const hasAny =
    configuredExpenseCount > 0 ||
    savingsGoals.length > 0 ||
    investmentGoals.length > 0;

  const labelParsed = parseReportingMonthKey(monthKey);
  const monthLabelHe = labelParsed
    ? formatReportingMonthLabel(labelParsed)
    : monthKey;

  return {
    monthKey,
    monthLabelHe,
    expenseOverview: {
      ...overview,
      unbudgetedExpenseAgorot: unbudgetedExpense as Agorot,
      overallStatus: overallExpenseStatus(overview),
    },
    expenseCategories,
    savingsGoals,
    investmentGoals,
    hasAnyConfiguration: hasAny,
  };
}

export async function getPreviousMonthBudgetSummary(
  householdId: string,
  todayISO = israelCalendarDateISO(),
): Promise<PreviousMonthBudgetSummary> {
  const current = getCurrentReportingMonth(new Date(todayISO + "T12:00:00"));
  const currentKey = `${current.year}-${String(current.month).padStart(2, "0")}`;
  const prevKey = shiftMonthKey(currentKey, -1);

  const snap = await buildMonthlyBudgetSnapshot(householdId, prevKey);
  if (!snap.hasAnyConfiguration) return null;

  await connectDatabase();
  const dismissed = await MonthlyBudgetSummaryDismissalModel.findOne({
    householdId: hid(householdId),
    sourceMonthKey: prevKey,
  }).lean();
  if (dismissed) return null;

  const savingsCompleted = snap.savingsGoals.filter(
    (g) => g.metrics.achieved,
  ).length;
  const investmentCompleted = snap.investmentGoals.filter(
    (g) => g.metrics.achieved,
  ).length;

  return {
    sourceMonthKey: prevKey,
    monthLabelHe: snap.monthLabelHe,
    withinCount: snap.expenseOverview.withinCount,
    approachingOrUtilizedCount:
      snap.expenseOverview.approachingCount + snap.expenseOverview.utilizedCount,
    exceededCount: snap.expenseOverview.exceededCount,
    savingsCompletedCount: savingsCompleted,
    investmentCompletedCount: investmentCompleted,
  };
}