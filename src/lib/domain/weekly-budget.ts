/**
 * Weekly budgets are optional, may span two calendar months, and are independent
 * of the selected reporting month. Calculations land in a later checkpoint.
 */
export type WeeklyBudgetId = string & { readonly __brand: unique symbol };

export type WeeklyBudgetRange =
  | { mode: "calendar-week"; weekStartISO: string }
  | { mode: "custom"; startISO: string; endISO: string };

export type WeeklyBudgetConfig = {
  id: WeeklyBudgetId;
  active: boolean;
  amountAgorot: number;
  range: WeeklyBudgetRange;
  categoryIds: string[];
  recurring: boolean;
};