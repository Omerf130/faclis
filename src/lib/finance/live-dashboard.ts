import mongoose from "mongoose";
import { connectDatabase } from "@/lib/db/connect";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { CategoryModel } from "@/lib/db/models/Category";
import {
  formatReportingMonthLabel,
  parseReportingMonthKey,
} from "@/lib/dates/reporting-month";
import type { LedgerTransaction } from "@/lib/domain/ledger-transaction";
import type { Agorot } from "@/lib/domain/money";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import {
  availableIncomePercent,
  computeMonthlyTotals,
  expenseBreakdown,
  percentChange,
  sixMonthSeries,
  type CategoryMeta,
} from "@/lib/finance/aggregations";
import { lastNMonthKeys, shiftMonthKey } from "@/lib/finance/month-key";
import { ensureDefaultCategories } from "@/lib/categories/ensure-defaults";

export type LiveRecentTransaction = {
  id: string;
  kind: TransactionKind;
  amountAgorot: Agorot;
  effectiveDateISO: string;
  description: string;
  categoryId: string;
  categoryNameHe: string;
};

export type LiveDashboardSnapshot = {
  monthKey: string;
  monthLabel: string;
  totals: ReturnType<typeof computeMonthlyTotals>;
  previousTotals: ReturnType<typeof computeMonthlyTotals>;
  availableIncomePercent: number | null;
  availableChangePercent: number | null;
  expenseBreakdown: ReturnType<typeof expenseBreakdown>;
  seriesSixMonth: ReturnType<typeof sixMonthSeries>;
  recentTransactions: LiveRecentTransaction[];
  hasMonthlyData: boolean;
};

export async function buildLiveDashboardSnapshot(
  householdId: string,
  monthKey: string,
): Promise<LiveDashboardSnapshot> {
  await connectDatabase();
  await ensureDefaultCategories(householdId);

  const hid = new mongoose.Types.ObjectId(householdId);
  const keys = lastNMonthKeys(monthKey, 6);
  const earliest = keys[0];
  const latest = keys[keys.length - 1];

  const [txDocs, categories] = await Promise.all([
    TransactionModel.find({
      householdId: hid,
      effectiveDateISO: { $gte: earliest + "-01", $lte: monthEndISO(latest) },
    })
      .sort({ effectiveDateISO: -1 })
      .lean(),
    CategoryModel.find({ householdId: hid }).lean(),
  ]);

  const categoryMeta = new Map<string, CategoryMeta>(
    categories.map((c) => [
      String(c._id),
      { nameHe: c.nameHe, color: c.color },
    ]),
  );

  const ledger: LedgerTransaction[] = txDocs.map((t) => ({
    kind: t.kind,
    amountAgorot: t.amountAgorot as Agorot,
    effectiveDateISO: t.effectiveDateISO,
    categoryId: String(t.categoryId),
  }));

  const parsed = parseReportingMonthKey(monthKey);
  const monthLabel = parsed
    ? formatReportingMonthLabel(parsed)
    : monthKey;

  const totals = computeMonthlyTotals(ledger, monthKey);
  const prevKey = shiftMonthKey(monthKey, -1);
  const previousTotals = computeMonthlyTotals(ledger, prevKey);

  const monthTx = ledger.filter(
    (t) => t.effectiveDateISO.startsWith(monthKey),
  );
  const recentTransactions: LiveRecentTransaction[] = txDocs
    .filter((t) => t.effectiveDateISO.startsWith(monthKey))
    .slice(0, 6)
    .map((t) => ({
      id: String(t._id),
      kind: t.kind,
      amountAgorot: t.amountAgorot as Agorot,
      effectiveDateISO: t.effectiveDateISO,
      description: t.description,
      categoryId: String(t.categoryId),
      categoryNameHe:
        categoryMeta.get(String(t.categoryId))?.nameHe ?? "ללא קטגוריה",
    }));

  return {
    monthKey,
    monthLabel,
    totals,
    previousTotals,
    availableIncomePercent: availableIncomePercent(
      totals.availableAgorot,
      totals.income,
    ),
    availableChangePercent: percentChange(
      totals.availableAgorot,
      previousTotals.availableAgorot,
    ),
    expenseBreakdown: expenseBreakdown(ledger, monthKey, categoryMeta),
    seriesSixMonth: sixMonthSeries(ledger, monthKey),
    recentTransactions,
    hasMonthlyData: monthTx.length > 0,
  };
}

function monthEndISO(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0));
  const day = String(last.getUTCDate()).padStart(2, "0");
  return `${y}-${String(m).padStart(2, "0")}-${day}`;
}