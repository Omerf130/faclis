import type { Agorot } from "@/lib/domain/money";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import { ilsToAgorot } from "@/lib/domain/money";

export type ResolvedWeeklyBudget =
  | { configured: false }
  | {
      configured: true;
      budgetAgorot: Agorot;
      source: "default" | "override";
    };

export type AssignedOutgoing = {
  kind: "expense" | "savings" | "investment";
  amountAgorot: Agorot;
};

export type WeeklyBudgetBreakdown = {
  expenseAgorot: Agorot;
  savingsAgorot: Agorot;
  investmentAgorot: Agorot;
};

export type WeeklyBudgetComputation = {
  configured: boolean;
  budgetAgorot: Agorot;
  consumedAgorot: Agorot;
  remainingAgorot: Agorot;
  utilizationPercent: number | null;
  breakdown: WeeklyBudgetBreakdown;
  visualState: "none" | "normal" | "warning" | "utilized" | "exceeded";
};

const OUTGOING: TransactionKind[] = ["expense", "savings", "investment"];

export function sumAssignedOutgoing(
  items: AssignedOutgoing[],
): WeeklyBudgetBreakdown & { total: Agorot } {
  let expenseAgorot = 0;
  let savingsAgorot = 0;
  let investmentAgorot = 0;
  for (const item of items) {
    if (item.kind === "expense") expenseAgorot += item.amountAgorot;
    if (item.kind === "savings") savingsAgorot += item.amountAgorot;
    if (item.kind === "investment") investmentAgorot += item.amountAgorot;
  }
  const total = (expenseAgorot + savingsAgorot + investmentAgorot) as Agorot;
  return {
    expenseAgorot: expenseAgorot as Agorot,
    savingsAgorot: savingsAgorot as Agorot,
    investmentAgorot: investmentAgorot as Agorot,
    total,
  };
}

export function computeWeeklyBudgetMetrics(
  resolved: ResolvedWeeklyBudget,
  assigned: AssignedOutgoing[],
): WeeklyBudgetComputation {
  if (!resolved.configured) {
    return {
      configured: false,
      budgetAgorot: 0 as Agorot,
      consumedAgorot: 0 as Agorot,
      remainingAgorot: 0 as Agorot,
      utilizationPercent: null,
      breakdown: {
        expenseAgorot: 0 as Agorot,
        savingsAgorot: 0 as Agorot,
        investmentAgorot: 0 as Agorot,
      },
      visualState: "none",
    };
  }

  const breakdown = sumAssignedOutgoing(assigned);
  const consumed = breakdown.total;
  const remaining = (resolved.budgetAgorot - consumed) as Agorot;
  let utilizationPercent: number | null;
  if (resolved.budgetAgorot === 0) {
    utilizationPercent = consumed > 0 ? 100 : 0;
  } else {
    utilizationPercent =
      Math.round((consumed / resolved.budgetAgorot) * 10000) / 100;
  }

  let visualState: WeeklyBudgetComputation["visualState"] = "normal";
  if (remaining < 0) visualState = "exceeded";
  else if (utilizationPercent !== null && utilizationPercent >= 100)
    visualState = "utilized";
  else if (utilizationPercent !== null && utilizationPercent >= 80)
    visualState = "warning";

  return {
    configured: true,
    budgetAgorot: resolved.budgetAgorot,
    consumedAgorot: consumed,
    remainingAgorot: remaining,
    utilizationPercent,
    breakdown: {
      expenseAgorot: breakdown.expenseAgorot,
      savingsAgorot: breakdown.savingsAgorot,
      investmentAgorot: breakdown.investmentAgorot,
    },
    visualState,
  };
}

export function isOutgoingKind(
  kind: TransactionKind,
): kind is AssignedOutgoing["kind"] {
  return OUTGOING.includes(kind);
}

/** Test helpers — scenario amounts in ILS */
export const SCENARIO_A = {
  budget: ilsToAgorot(1500),
  expense: ilsToAgorot(850),
  savings: ilsToAgorot(100),
  investment: ilsToAgorot(100),
} as const;