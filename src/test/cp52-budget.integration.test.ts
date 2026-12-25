import mongoose from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FACLIS_TEST_DB_NAME, getTestMongoUri } from "@/lib/db/config";
import { CategoryModel } from "@/lib/db/models/Category";
import { MonthlyCategoryPlanDefaultModel } from "@/lib/db/models/MonthlyCategoryPlanDefault";
import { MonthlyCategoryPlanOverrideModel } from "@/lib/db/models/MonthlyCategoryPlanOverride";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { WeeklyBudgetDefaultModel } from "@/lib/db/models/WeeklyBudgetDefault";
import { WeeklyBudgetOverrideModel } from "@/lib/db/models/WeeklyBudgetOverride";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import type { BudgetReport } from "@/lib/reports/budget-report";
import { resolveReportPeriod } from "@/lib/reports/report-period";
import { buildReportData } from "@/lib/reports/report-service";
import { connectIntegrationDatabase, disconnectIntegrationDatabase } from "@/test/integration-db";

const id = () => new mongoose.Types.ObjectId();
const householdId = id();
const other = id();
const food = id(), outside = id(), savings = id(), secondGoal = id(), investment = id();

async function report(from: string, to: string, today = "2026-06-17") {
  const resolved = resolveReportPeriod({ period: "custom", from, to, monthKey: "2026-06" });
  if (!resolved.ok) throw new Error(resolved.errorHe);
  const { details } = await buildReportData(String(householdId), resolved.period, today, "budgets");
  if (details?.tab !== "budgets") throw new Error("Missing budget report");
  return details.report;
}

describe("CP5.2 historical budgets (MONGODB_URI_TEST → faclis_test)", () => {
  let history: BudgetReport;
  beforeAll(async () => {
    getTestMongoUri();
    process.env.FACLIS_INTEGRATION_TEST = "1";
    await connectIntegrationDatabase();
    expect(mongoose.connection.db?.databaseName).toBe(FACLIS_TEST_DB_NAME);
    function category(_id: mongoose.Types.ObjectId, nameHe: string, kind: TransactionKind) {
      return { householdId, _id, nameHe, kinds: [kind], iconKey: "wallet", color: "#111111", archived: _id === food };
    }
    await CategoryModel.insertMany([
      category(food, "מזון", "expense"), category(outside, "שונות", "expense"),
      category(savings, "חיסכון", "savings"), category(secondGoal, "חופשה", "savings"),
      category(investment, "השקעה", "investment"),
    ]);
    await MonthlyCategoryPlanDefaultModel.insertMany([
      { householdId, categoryId: food, effectiveFromMonthKey: "2024-01", amountAgorot: 100 },
      { householdId, categoryId: food, effectiveFromMonthKey: "2025-08", amountAgorot: 1000 },
      { householdId, categoryId: food, effectiveFromMonthKey: "2026-02", amountAgorot: 2000 },
      { householdId, categoryId: food, effectiveFromMonthKey: "2026-05", amountAgorot: 0, enabled: false },
      { householdId, categoryId: food, effectiveFromMonthKey: "2026-07", amountAgorot: 5000 },
      { householdId, categoryId: savings, effectiveFromMonthKey: "2026-04", amountAgorot: 300 },
      { householdId, categoryId: savings, effectiveFromMonthKey: "2026-06", amountAgorot: 600 },
      { householdId, categoryId: investment, effectiveFromMonthKey: "2026-05", amountAgorot: 500 },
      { householdId: other, categoryId: food, effectiveFromMonthKey: "2026-01", amountAgorot: 12345 },
    ]);
    await MonthlyCategoryPlanOverrideModel.insertMany([
      { householdId, categoryId: food, monthKey: "2026-03", amountAgorot: 0 },
      { householdId, categoryId: food, monthKey: "2026-04", amountAgorot: 0, enabled: false },
      { householdId, categoryId: food, monthKey: "2026-06", amountAgorot: 1200 },
      { householdId, categoryId: secondGoal, monthKey: "2026-05", amountAgorot: 100 },
      { householdId, categoryId: investment, monthKey: "2026-06", amountAgorot: 50 },
    ]);
    await WeeklyBudgetDefaultModel.insertMany([
      { householdId, effectiveFromWeekSunday: "2026-05-24", budgetAgorot: 2000 },
      { householdId, effectiveFromWeekSunday: "2026-06-07", budgetAgorot: 1500 },
      { householdId: other, effectiveFromWeekSunday: "2026-05-31", budgetAgorot: 9999 },
    ]);
    await WeeklyBudgetOverrideModel.create({ householdId, weekSundayISO: "2026-06-07", budgetAgorot: 0 });
    function tx(categoryId: mongoose.Types.ObjectId, kind: TransactionKind, amountAgorot: number, effectiveDateISO: string, weeklyBudgetId?: string) {
      return { householdId, categoryId, kind, amountAgorot, effectiveDateISO, weeklyBudgetId, description: "CP5.2" };
    }
    await TransactionModel.insertMany([
      tx(food, "expense", 999, "2026-01-09"),
      tx(food, "expense", 1200, "2026-01-10"),
      tx(food, "expense", 1800, "2026-02-15"),
      tx(food, "expense", 100, "2026-03-20"),
      tx(food, "expense", 300, "2026-04-15"),
      tx(food, "expense", 350, "2026-05-10", "2026-05-10"),
      tx(food, "expense", 1300, "2026-06-16", "2026-05-31"),
      tx(outside, "expense", 42, "2026-06-10", "2026-06-07"),
      tx(outside, "expense", 250, "2026-06-01"),
      tx(savings, "savings", 500, "2026-03-01"),
      tx(savings, "savings", 300, "2026-04-15"),
      tx(savings, "savings", 600, "2026-05-31", "2026-05-31"),
      tx(savings, "savings", 900, "2026-06-17", "2026-06-14"),
      tx(investment, "investment", 550, "2026-05-25", "2026-05-24"),
      tx(investment, "investment", 50, "2026-06-09", "2026-05-31"),
      tx(outside, "income", 1234, "2026-06-01", "2026-05-31"),
      tx(food, "expense", 999, "2026-06-18", "2026-05-31"),
      { ...tx(food, "expense", 999, "2026-06-02", "2026-05-31"), householdId: other },
    ]);
    history = await report("2026-01-10", "2026-07-31");
  });

  afterAll(async () => {
    if (mongoose.connection.db?.databaseName !== FACLIS_TEST_DB_NAME) return;
    const filter = { householdId: { $in: [householdId, other] } };
    await Promise.all([
      TransactionModel.deleteMany(filter), CategoryModel.deleteMany(filter),
      MonthlyCategoryPlanDefaultModel.deleteMany(filter), MonthlyCategoryPlanOverrideModel.deleteMany(filter),
      WeeklyBudgetDefaultModel.deleteMany(filter), WeeklyBudgetOverrideModel.deleteMany(filter),
    ]);
    await disconnectIntegrationDatabase();
  });

  it("resolves archived plans by month, distinguishing disabled, absent and zero budgets", () => {
    expect(history.monthly.months.map((m) => [
      m.periodStatus, m.configured ? m.budgetAgorot : null, m.actualAgorot, m.outsideAgorot,
    ])).toEqual([
      ["partial", 1000, 1200, 0], ["complete", 2000, 1800, 0], ["complete", 0, 100, 0],
      ["complete", null, 0, 300], ["complete", null, 0, 350], ["current", 1200, 1300, 292],
    ]);
    expect(history.monthly.months[1].status).toBe("approaching");
    expect(history.monthly).toMatchObject({
      budgetAgorot: 4200, actualAgorot: 4400, outsideAgorot: 942, remainingAgorot: -200,
      utilizationPercent: 104.76, within: 1, over: 1,
      categories: [{ archived: true, applicableMonths: 4, completedOver: 1, actualAgorot: 4400 }],
    });
  });

  it("counts only completed months meeting every configured goal of that type", () => {
    expect(history.monthly.savings).toMatchObject({
      goalAgorot: 1300, actualAgorot: 1800, completionPercent: 138.46, completedMonths: 2, achievedMonths: 1,
    });
    expect(history.monthly.investment).toMatchObject({
      goalAgorot: 550, actualAgorot: 600, completionPercent: 109.09, completedMonths: 1, achievedMonths: 1,
    });
  });

  it("uses explicit outgoing assignments and separates boundary and current weeks", async () => {
    const { weekly } = await report("2026-05-26", "2026-06-24");
    expect(weekly).toMatchObject({
      budgetAgorot: 2000, consumedAgorot: 1992, remainingAgorot: 8, utilizationPercent: 99.6,
      within: 1, over: 1,
      completed: [
        { startISO: "2026-05-31", budgetAgorot: 2000, assignedAgorot: 1950 },
        { startISO: "2026-06-07", budgetAgorot: 0, assignedAgorot: 42 },
      ],
      incomplete: [
        { startISO: "2026-05-24", boundary: true, assignedAgorot: 550 },
        { startISO: "2026-06-14", current: true, boundary: false, budgetAgorot: 1500, assignedAgorot: 900 },
      ],
    });
    expect(history.weekly).toMatchObject({ within: 2, over: 1 });
    expect(history.weekly.completed.find((w) => w.startISO === "2026-05-10"))
      .toMatchObject({ configured: false, assignedAgorot: 350 });
  });

  it("never counts a split week or a current month on its last day as completed", async () => {
    const { monthly, weekly } = await report("2026-02-01", "2026-02-28", "2026-02-28");
    expect(monthly).toMatchObject({ within: 0, over: 0, months: [{ periodStatus: "current" }] });
    expect(weekly.incomplete).toMatchObject([{ startISO: "2026-02-22", current: true }]);
    const single = await report("2026-06-08", "2026-06-10");
    expect(single.weekly.completed).toHaveLength(0);
    expect(single.weekly.incomplete).toMatchObject([{ boundary: true, assignedAgorot: 42 }]);
    expect(single.monthly.savings).toMatchObject({ goalAgorot: 600, actualAgorot: 0, completedMonths: 0 });
  });
});
