import { describe, expect, it } from "vitest";
import { ilsToAgorot } from "@/lib/domain/money";
import {
  computeWeeklyBudgetMetrics,
  SCENARIO_A,
  type AssignedOutgoing,
} from "@/lib/finance/weekly-budget-core";
import { weekSundayContaining } from "@/lib/dates/israel-week";

describe("weekly budget scenarios", () => {
  const budget = SCENARIO_A.budget;
  const resolved = {
    configured: true as const,
    budgetAgorot: budget,
    source: "override" as const,
  };

  it("Scenario A — normal utilization 70%", () => {
    const assigned: AssignedOutgoing[] = [
      { kind: "expense", amountAgorot: SCENARIO_A.expense },
      { kind: "savings", amountAgorot: SCENARIO_A.savings },
      { kind: "investment", amountAgorot: SCENARIO_A.investment },
    ];
    const m = computeWeeklyBudgetMetrics(resolved, assigned);
    expect(m.consumedAgorot).toBe(ilsToAgorot(1050));
    expect(m.remainingAgorot).toBe(ilsToAgorot(450));
    expect(m.utilizationPercent).toBe(70);
  });

  it("Scenario B — allocate remainder to 100%", () => {
    const assigned: AssignedOutgoing[] = [
      { kind: "expense", amountAgorot: SCENARIO_A.expense },
      { kind: "savings", amountAgorot: SCENARIO_A.savings },
      { kind: "investment", amountAgorot: ilsToAgorot(550) },
    ];
    const m = computeWeeklyBudgetMetrics(resolved, assigned);
    expect(m.consumedAgorot).toBe(budget);
    expect(m.remainingAgorot).toBe(0);
    expect(m.utilizationPercent).toBe(100);
  });

  it("Scenario C — exceeded deficit", () => {
    const assigned: AssignedOutgoing[] = [
      { kind: "expense", amountAgorot: ilsToAgorot(850) },
      { kind: "savings", amountAgorot: ilsToAgorot(100) },
      { kind: "investment", amountAgorot: ilsToAgorot(100) },
      { kind: "investment", amountAgorot: ilsToAgorot(450) },
      { kind: "expense", amountAgorot: ilsToAgorot(200) },
    ];
    const m = computeWeeklyBudgetMetrics(resolved, assigned);
    expect(m.consumedAgorot).toBe(ilsToAgorot(1700));
    expect(m.remainingAgorot).toBe(ilsToAgorot(-200));
    expect(m.utilizationPercent).toBeCloseTo(113.33, 2);
    expect(m.visualState).toBe("exceeded");
  });

  it("unconfigured budget", () => {
    const m = computeWeeklyBudgetMetrics({ configured: false }, []);
    expect(m.configured).toBe(false);
    expect(m.utilizationPercent).toBeNull();
    expect(m.visualState).toBe("none");
  });
});

describe("Israel week Sunday", () => {
  it("Scenario D week — Dec 27 2026 is Sunday", () => {
    expect(weekSundayContaining("2026-12-27")).toBe("2026-12-27");
    expect(weekSundayContaining("2027-01-02")).toBe("2026-12-27");
  });
});