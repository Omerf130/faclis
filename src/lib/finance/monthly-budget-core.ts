import type { Agorot } from "@/lib/domain/money";
import { ilsToAgorot } from "@/lib/domain/money";

export type ResolvedMonthlyPlan =
  | { configured: false }
  | {
      configured: true;
      amountAgorot: Agorot;
      source: "default" | "override";
    };

export type ExpenseBudgetStatus =
  | "within"
  | "approaching"
  | "utilized"
  | "exceeded";

export type ExpenseCategoryMetrics = {
  configured: boolean;
  budgetAgorot: Agorot;
  actualAgorot: Agorot;
  remainingAgorot: Agorot;
  utilizationPercent: number | null;
  status: ExpenseBudgetStatus;
};

export type GoalMetrics = {
  configured: boolean;
  goalAgorot: Agorot;
  actualAgorot: Agorot;
  remainingToGoalAgorot: Agorot;
  completionPercent: number | null;
  achieved: boolean;
  exceeded: boolean;
};

export function computeExpenseCategoryMetrics(
  resolved: ResolvedMonthlyPlan,
  actualAgorot: Agorot,
): ExpenseCategoryMetrics {
  if (!resolved.configured) {
    return {
      configured: false,
      budgetAgorot: 0 as Agorot,
      actualAgorot,
      remainingAgorot: 0 as Agorot,
      utilizationPercent: null,
      status: "within",
    };
  }
  const budget = resolved.amountAgorot;
  const remaining = (budget - actualAgorot) as Agorot;
  let utilizationPercent: number | null;
  if (budget === 0) {
    utilizationPercent = actualAgorot > 0 ? 100 : 0;
  } else {
    utilizationPercent = Math.round((actualAgorot / budget) * 10000) / 100;
  }
  let status: ExpenseBudgetStatus = "within";
  if (utilizationPercent !== null) {
    if (utilizationPercent > 100) status = "exceeded";
    else if (utilizationPercent === 100) status = "utilized";
    else if (utilizationPercent >= 85) status = "approaching";
  }
  return {
    configured: true,
    budgetAgorot: budget,
    actualAgorot,
    remainingAgorot: remaining,
    utilizationPercent,
    status,
  };
}

export function computeGoalMetrics(
  resolved: ResolvedMonthlyPlan,
  actualAgorot: Agorot,
): GoalMetrics {
  if (!resolved.configured) {
    return {
      configured: false,
      goalAgorot: 0 as Agorot,
      actualAgorot,
      remainingToGoalAgorot: 0 as Agorot,
      completionPercent: null,
      achieved: false,
      exceeded: false,
    };
  }
  const goal = resolved.amountAgorot;
  let completionPercent: number | null;
  if (goal === 0) {
    completionPercent = actualAgorot > 0 ? 100 : 0;
  } else {
    completionPercent = Math.round((actualAgorot / goal) * 10000) / 100;
  }
  const remainingToGoal = Math.max(0, goal - actualAgorot) as Agorot;
  const achieved = actualAgorot >= goal && goal > 0;
  const exceeded = actualAgorot > goal && goal > 0;
  return {
    configured: true,
    goalAgorot: goal,
    actualAgorot,
    remainingToGoalAgorot: remainingToGoal,
    completionPercent,
    achieved: achieved || (goal === 0 && actualAgorot === 0),
    exceeded,
  };
}

export function aggregateExpenseOverview(
  rows: ExpenseCategoryMetrics[],
): {
  totalBudgetAgorot: Agorot;
  actualInBudgetedAgorot: Agorot;
  remainingAgorot: Agorot;
  utilizationPercent: number | null;
  withinCount: number;
  approachingCount: number;
  utilizedCount: number;
  exceededCount: number;
} {
  let totalBudget = 0;
  let actual = 0;
  let within = 0;
  let approaching = 0;
  let utilized = 0;
  let exceeded = 0;
  for (const r of rows) {
    if (!r.configured) continue;
    totalBudget += r.budgetAgorot;
    actual += r.actualAgorot;
    if (r.status === "within") within++;
    if (r.status === "approaching") approaching++;
    if (r.status === "utilized") utilized++;
    if (r.status === "exceeded") exceeded++;
  }
  const totalBudgetAgorot = totalBudget as Agorot;
  const actualInBudgetedAgorot = actual as Agorot;
  const remainingAgorot = (totalBudget - actual) as Agorot;
  let utilizationPercent: number | null = null;
  if (totalBudget > 0) {
    utilizationPercent = Math.round((actual / totalBudget) * 10000) / 100;
  } else if (rows.some((r) => r.configured)) {
    utilizationPercent = actual > 0 ? 100 : 0;
  }
  return {
    totalBudgetAgorot,
    actualInBudgetedAgorot,
    remainingAgorot,
    utilizationPercent,
    withinCount: within,
    approachingCount: approaching,
    utilizedCount: utilized,
    exceededCount: exceeded,
  };
}

/** CP4.2 test fixtures (ILS) */
export const MONTHLY_SCENARIO_A = {
  budget: ilsToAgorot(1800),
  expense: ilsToAgorot(1250),
} as const;

export const MONTHLY_SCENARIO_B = {
  budget: ilsToAgorot(800),
  expense700: ilsToAgorot(700),
  expense950: ilsToAgorot(950),
} as const;