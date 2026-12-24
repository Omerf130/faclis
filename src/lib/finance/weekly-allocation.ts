import { isValidWeekSundayISO, weekSundayContaining } from "@/lib/dates/israel-week";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import { isOutgoingKind } from "@/lib/finance/weekly-budget-core";

export function parseWeeklyAllocationFromForm(
  formData: FormData,
  kind: TransactionKind,
):
  | { ok: true; weeklyBudgetId?: string }
  | { ok: false; errorHe: string } {
  const enabled = formData.get("weeklyBudgetEnabled") === "on";
  if (kind === "income") {
    if (enabled) {
      return {
        ok: false,
        errorHe: "לא ניתן לשייך הכנסות לתקציב שבועי",
      };
    }
    return { ok: true, weeklyBudgetId: undefined };
  }

  if (!isOutgoingKind(kind)) {
    return { ok: true, weeklyBudgetId: undefined };
  }

  if (!enabled) {
    return { ok: true, weeklyBudgetId: undefined };
  }

  const week = String(formData.get("weeklyBudgetWeekSunday") ?? "").trim();
  if (!isValidWeekSundayISO(week)) {
    return { ok: false, errorHe: "יש לבחור שבוע תקין (יום ראשון) לשיוך תקציבי" };
  }
  return { ok: true, weeklyBudgetId: week };
}

export function suggestWeekForEffectiveDate(effectiveDateISO: string): string {
  return weekSundayContaining(effectiveDateISO);
}