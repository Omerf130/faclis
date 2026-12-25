import mongoose from "mongoose";
import { connectDatabase } from "@/lib/db/connect";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { WeeklyBudgetDefaultModel } from "@/lib/db/models/WeeklyBudgetDefault";
import { WeeklyBudgetOverrideModel } from "@/lib/db/models/WeeklyBudgetOverride";
import { WeeklyBudgetNotificationDismissalModel } from "@/lib/db/models/WeeklyBudgetNotificationDismissal";
import {
  formatIsraelWeekRangeHe,
  israelCalendarDateISO,
  isValidWeekSundayISO,
  previousWeekSunday,
  weekRangeFromSunday,
  weekSundayContaining,
  weekTemporalState,
  type WeekTemporalState,
} from "@/lib/dates/israel-week";
import type { Agorot } from "@/lib/domain/money";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import {
  computeWeeklyBudgetMetrics,
  isOutgoingKind,
  sumAssignedOutgoing,
  type AssignedOutgoing,
  type ResolvedWeeklyBudget,
  type WeeklyBudgetComputation,
} from "@/lib/finance/weekly-budget-core";

export type WeeklyAssignedTransaction = {
  id: string;
  kind: TransactionKind;
  amountAgorot: Agorot;
  description: string;
  effectiveDateISO: string;
  categoryNameHe: string;
};

export type WeeklyBudgetSnapshot = {
  weekSundayISO: string;
  rangeLabelHe: string;
  temporal: WeekTemporalState;
  resolved: ResolvedWeeklyBudget;
  hasOverride: boolean;
  metrics: WeeklyBudgetComputation;
  /** Sum of assigned outgoing txs regardless of whether a budget is configured. */
  assignedConsumptionAgorot: Agorot;
  transactions: WeeklyAssignedTransaction[];
};

export type PreviousWeekNotification = {
  sourceWeekSundayISO: string;
  rangeLabelHe: string;
  remainingAgorot: Agorot;
} | null;

function hid(householdId: string) {
  return new mongoose.Types.ObjectId(householdId);
}

type BudgetValue = { budgetAgorot: number };

function resolveBudget(
  override?: BudgetValue | null,
  fallback?: BudgetValue | null,
): ResolvedWeeklyBudget & { hasOverride: boolean } {
  const value = override ?? fallback;
  if (!value) return { configured: false, hasOverride: false };
  return {
    configured: true,
    budgetAgorot: value.budgetAgorot as Agorot,
    source: override ? "override" : "default",
    hasOverride: !!override,
  };
}

export async function resolveWeeklyBudget(
  householdId: string,
  weekSundayISO: string,
): Promise<ResolvedWeeklyBudget & { hasOverride: boolean }> {
  await connectDatabase();
  const override = await WeeklyBudgetOverrideModel.findOne({
    householdId: hid(householdId),
    weekSundayISO,
  }).lean();
  if (override) return resolveBudget(override);

  const defaultRow = await WeeklyBudgetDefaultModel.findOne({
    householdId: hid(householdId),
    effectiveFromWeekSunday: { $lte: weekSundayISO },
  })
    .sort({ effectiveFromWeekSunday: -1 })
    .lean();

  return resolveBudget(null, defaultRow);
}

/** Consecutive Sundays, oldest first. Overrides never replace the running default. */
export async function resolveWeeklyBudgetHistory(householdId: string, sundays: string[]) {
  const result = new Map<string, ResolvedWeeklyBudget>();
  if (!sundays.length) return result;
  await connectDatabase();
  const household = hid(householdId);
  const [defaults, overrides] = await Promise.all([
    WeeklyBudgetDefaultModel.aggregate<BudgetValue & { _id: string }>([
      { $match: { householdId: household, effectiveFromWeekSunday: { $lte: sundays.at(-1) } } },
      { $sort: { effectiveFromWeekSunday: -1 } },
      { $group: {
        _id: { $max: ["$effectiveFromWeekSunday", sundays[0]] },
        budgetAgorot: { $first: "$budgetAgorot" },
      } },
    ]),
    WeeklyBudgetOverrideModel.find({ householdId: household, weekSundayISO: { $in: sundays } })
      .select("weekSundayISO budgetAgorot").lean(),
  ]);
  const changes = new Map(defaults.map((d) => [d._id, d]));
  const exceptions = new Map(overrides.map((o) => [o.weekSundayISO, o]));
  let fallback: BudgetValue | undefined;
  for (const sunday of sundays) {
    fallback = changes.get(sunday) ?? fallback;
    result.set(sunday, resolveBudget(exceptions.get(sunday), fallback));
  }
  return result;
}

export async function loadAssignedForWeek(
  householdId: string,
  weekSundayISO: string,
  session?: mongoose.ClientSession,
): Promise<AssignedOutgoing[]> {
  await connectDatabase();
  let query = TransactionModel.find({
    householdId: hid(householdId),
    weeklyBudgetId: weekSundayISO,
    kind: { $in: ["expense", "savings", "investment"] },
  });
  if (session) query = query.session(session);
  const docs = await query.lean();
  const out: AssignedOutgoing[] = [];
  for (const d of docs) {
    if (!isOutgoingKind(d.kind)) continue;
    out.push({
      kind: d.kind,
      amountAgorot: d.amountAgorot as Agorot,
    });
  }
  return out;
}

export async function buildWeeklyBudgetSnapshot(
  householdId: string,
  weekSundayISO: string,
  todayISO = israelCalendarDateISO(),
): Promise<WeeklyBudgetSnapshot> {
  if (!isValidWeekSundayISO(weekSundayISO)) {
    throw new Error("מזהה שבוע לא תקין");
  }
  const resolved = await resolveWeeklyBudget(householdId, weekSundayISO);
  const assigned = await loadAssignedForWeek(householdId, weekSundayISO);
  const assignedConsumptionAgorot = sumAssignedOutgoing(assigned).total;
  const metrics = computeWeeklyBudgetMetrics(resolved, assigned);

  const txs = await TransactionModel.find({
    householdId: hid(householdId),
    weeklyBudgetId: weekSundayISO,
    kind: { $in: ["expense", "savings", "investment"] },
  })
    .sort({ effectiveDateISO: -1, _id: -1 })
    .lean();

  const categoryIds = [...new Set(txs.map((t) => String(t.categoryId)))];
  const { CategoryModel } = await import("@/lib/db/models/Category");
  const cats = await CategoryModel.find({
    householdId: hid(householdId),
    _id: { $in: categoryIds.map((id) => new mongoose.Types.ObjectId(id)) },
  }).lean();
  const nameById = new Map(cats.map((c) => [String(c._id), c.nameHe]));

  return {
    weekSundayISO,
    rangeLabelHe: formatIsraelWeekRangeHe(weekSundayISO),
    temporal: weekTemporalState(weekSundayISO, todayISO),
    resolved: resolved.configured
      ? {
          configured: true,
          budgetAgorot: resolved.budgetAgorot,
          source: resolved.source,
        }
      : { configured: false },
    hasOverride: resolved.hasOverride,
    metrics,
    assignedConsumptionAgorot,
    transactions: txs.map((t) => ({
      id: String(t._id),
      kind: t.kind,
      amountAgorot: t.amountAgorot as Agorot,
      description: t.description,
      effectiveDateISO: t.effectiveDateISO,
      categoryNameHe: nameById.get(String(t.categoryId)) ?? "—",
    })),
  };
}

export async function getPreviousWeekPositiveNotification(
  householdId: string,
  todayISO = israelCalendarDateISO(),
): Promise<PreviousWeekNotification> {
  const currentSunday = weekSundayContaining(todayISO);
  const prevSunday = previousWeekSunday(currentSunday);
  const resolved = await resolveWeeklyBudget(householdId, prevSunday);
  if (!resolved.configured) return null;

  const assigned = await loadAssignedForWeek(householdId, prevSunday);
  const metrics = computeWeeklyBudgetMetrics(resolved, assigned);
  if (metrics.remainingAgorot <= 0) return null;

  await connectDatabase();
  const dismissed = await WeeklyBudgetNotificationDismissalModel.findOne({
    householdId: hid(householdId),
    sourceWeekSundayISO: prevSunday,
  }).lean();
  if (dismissed) return null;

  return {
    sourceWeekSundayISO: prevSunday,
    rangeLabelHe: formatIsraelWeekRangeHe(prevSunday),
    remainingAgorot: metrics.remainingAgorot,
  };
}

export { weekRangeFromSunday, weekSundayContaining, israelCalendarDateISO };