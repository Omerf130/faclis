import type { TransactionKind } from "@/lib/domain/transaction-types";
import type { Agorot } from "@/lib/domain/money";
import { formatIlsFromAgorot } from "@/lib/domain/money";
import type { LedgerTransaction } from "@/lib/domain/ledger-transaction";
import {
  effectiveDateToMonthKey,
  lastNMonthKeys,
  monthKeyToLabelShort,
} from "@/lib/finance/month-key";

export type MonthlyTotals = Record<TransactionKind, Agorot> & {
  availableAgorot: Agorot;
};

export type CategoryMeta = {
  nameHe: string;
  color: string;
};

export function filterTransactionsForMonth(
  transactions: LedgerTransaction[],
  monthKey: string,
): LedgerTransaction[] {
  return transactions.filter(
    (t) => effectiveDateToMonthKey(t.effectiveDateISO) === monthKey,
  );
}

export function sumByKind(
  transactions: LedgerTransaction[],
  kind: TransactionKind,
): Agorot {
  const total = transactions
    .filter((t) => t.kind === kind)
    .reduce((sum, t) => sum + t.amountAgorot, 0);
  return total as Agorot;
}

export function computeMonthlyTotals(
  transactions: LedgerTransaction[],
  monthKey: string,
): MonthlyTotals {
  const monthTx = filterTransactionsForMonth(transactions, monthKey);
  const income = sumByKind(monthTx, "income");
  const expense = sumByKind(monthTx, "expense");
  const savings = sumByKind(monthTx, "savings");
  const investment = sumByKind(monthTx, "investment");
  const available = (income - expense - savings - investment) as Agorot;
  return {
    income,
    expense,
    savings,
    investment,
    availableAgorot: available,
  };
}

export function formatSignedAgorot(
  agorot: Agorot,
  kind: TransactionKind,
): string {
  const formatted = formatIlsFromAgorot(Math.abs(agorot) as Agorot);
  if (kind === "income") return `+${formatted}`;
  return `−${formatted}`;
}

export type CategoryExpenseSlice = {
  categoryId: string;
  nameHe: string;
  color: string;
  agorot: Agorot;
  percent: number;
};

export function expenseBreakdown(
  transactions: LedgerTransaction[],
  monthKey: string,
  categoryMeta: Map<string, CategoryMeta>,
): CategoryExpenseSlice[] {
  const monthTx = filterTransactionsForMonth(transactions, monthKey).filter(
    (t) => t.kind === "expense",
  );
  const byCategory = new Map<string, number>();
  for (const tx of monthTx) {
    const id = tx.categoryId ?? "unknown";
    byCategory.set(id, (byCategory.get(id) ?? 0) + tx.amountAgorot);
  }
  const total = monthTx.reduce((s, t) => s + t.amountAgorot, 0);
  if (total === 0) return [];

  return [...byCategory.entries()]
    .map(([categoryId, amount]) => {
      const meta = categoryMeta.get(categoryId);
      return {
        categoryId,
        nameHe: meta?.nameHe ?? "ללא קטגוריה",
        color: meta?.color ?? "#94A3B8",
        agorot: amount as Agorot,
        percent: Math.round((amount / total) * 100),
      };
    })
    .sort((a, b) => b.agorot - a.agorot);
}

export type MonthSeriesPoint = {
  monthKey: string;
  labelShort: string;
  income: Agorot;
  expense: Agorot;
  available: Agorot;
};

export function sixMonthSeries(
  transactions: LedgerTransaction[],
  endingMonthKey: string,
): MonthSeriesPoint[] {
  const keys = lastNMonthKeys(endingMonthKey, 6);
  return keys.map((monthKey) => {
    const totals = computeMonthlyTotals(transactions, monthKey);
    return {
      monthKey,
      labelShort: monthKeyToLabelShort(monthKey),
      income: totals.income,
      expense: totals.expense,
      available: totals.availableAgorot,
    };
  });
}

export function percentChange(
  current: number,
  previous: number,
): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

export function availableIncomePercent(
  available: Agorot,
  income: Agorot,
): number | null {
  if (income === 0) return null;
  return Math.round((available / income) * 100);
}