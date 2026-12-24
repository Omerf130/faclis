import type { ExpenseBudgetStatus } from "@/lib/finance/monthly-budget-core";

export const EXPENSE_STATUS_LABEL: Record<ExpenseBudgetStatus, string> = {
  within: "בגבולות התקציב",
  approaching: "מתקרב לתקרה",
  utilized: "נוצל במלואו",
  exceeded: "חריגה",
};

export function utilizationLabel(percent: number | null): string {
  if (percent === null) return "—";
  return `${Math.round(percent * 10) / 10}%`;
}

export function clampBarWidth(percent: number | null): number {
  if (percent === null) return 0;
  return Math.min(100, Math.max(0, percent));
}