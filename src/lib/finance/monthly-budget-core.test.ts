import { describe, expect, it } from "vitest";
import { ilsToAgorot } from "@/lib/domain/money";
import {
  computeExpenseCategoryMetrics,
  computeGoalMetrics,
  MONTHLY_SCENARIO_A,
  MONTHLY_SCENARIO_B,
} from "@/lib/finance/monthly-budget-core";

describe("monthly budget scenarios", () => {
  const expenseResolved = {
    configured: true as const,
    amountAgorot: MONTHLY_SCENARIO_A.budget,
    source: "default" as const,
  };

  it("Scenario A — expense 69.44% within", () => {
    const m = computeExpenseCategoryMetrics(
      expenseResolved,
      MONTHLY_SCENARIO_A.expense,
    );
    expect(m.remainingAgorot).toBe(ilsToAgorot(550));
    expect(m.utilizationPercent).toBeCloseTo(69.44, 2);
    expect(m.status).toBe("within");
  });

  it("Scenario B — approaching then deficit", () => {
    const resolved = {
      configured: true as const,
      amountAgorot: MONTHLY_SCENARIO_B.budget,
      source: "override" as const,
    };
    const m1 = computeExpenseCategoryMetrics(
      resolved,
      MONTHLY_SCENARIO_B.expense700,
    );
    expect(m1.utilizationPercent).toBe(87.5);
    expect(m1.status).toBe("approaching");

    const m2 = computeExpenseCategoryMetrics(
      resolved,
      MONTHLY_SCENARIO_B.expense950,
    );
    expect(m2.remainingAgorot).toBe(ilsToAgorot(-150));
    expect(m2.utilizationPercent).toBeCloseTo(118.75, 2);
    expect(m2.status).toBe("exceeded");
  });

  it("Scenario C — savings goal", () => {
    const goal = {
      configured: true as const,
      amountAgorot: ilsToAgorot(1000),
      source: "default" as const,
    };
    const m1 = computeGoalMetrics(goal, ilsToAgorot(750));
    expect(m1.remainingToGoalAgorot).toBe(ilsToAgorot(250));
    expect(m1.completionPercent).toBe(75);
    const m2 = computeGoalMetrics(goal, ilsToAgorot(1200));
    expect(m2.completionPercent).toBe(120);
    expect(m2.achieved).toBe(true);
  });

  it("Scenario D — investment 100%", () => {
    const goal = {
      configured: true as const,
      amountAgorot: ilsToAgorot(500),
      source: "default" as const,
    };
    const m = computeGoalMetrics(goal, ilsToAgorot(500));
    expect(m.completionPercent).toBe(100);
    expect(m.achieved).toBe(true);
  });
});