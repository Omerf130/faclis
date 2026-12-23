import { ilsToAgorot } from "@/lib/domain/money";
import type { WeeklyBudgetPeriod } from "@/lib/finance/weekly-budget";

/** Deterministic “today” for weekly period UX (independent of reporting month). */
export const DEMO_TODAY_ISO = "2026-12-23";

/**
 * Optional scenario override for visual QA. When null, metrics come from fixtures + compute.
 * Values: warning | utilized | exceeded | none
 */
export type WeeklyBudgetScenario =
  | "computed"
  | "none"
  | "warning"
  | "utilized"
  | "exceeded";

export const WEEKLY_BUDGET_SCENARIO: WeeklyBudgetScenario = "computed";

export const DEMO_WEEKLY_BUDGET: WeeklyBudgetPeriod = {
  id: "demo-week",
  active: true,
  budgetAgorot: ilsToAgorot(1500),
  startISO: "2026-12-20",
  endISO: "2026-12-26",
};

export function resolveWeeklyBudgetPeriod(): WeeklyBudgetPeriod | null {
  if (WEEKLY_BUDGET_SCENARIO === "none") return null;
  if (
    WEEKLY_BUDGET_SCENARIO === "warning" ||
    WEEKLY_BUDGET_SCENARIO === "utilized" ||
    WEEKLY_BUDGET_SCENARIO === "exceeded"
  ) {
    return { ...DEMO_WEEKLY_BUDGET, active: true };
  }
  return DEMO_WEEKLY_BUDGET;
}