import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { registerPersonalWorkspace } from "@/lib/auth/register-user";
import {
  FACLIS_DB_NAME,
  FACLIS_TEST_DB_NAME,
  getTestMongoUri,
} from "@/lib/db/config";
import { HouseholdModel } from "@/lib/db/models/Household";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { UserModel } from "@/lib/db/models/User";
import { CategoryModel } from "@/lib/db/models/Category";
import { MonthlyCategoryPlanDefaultModel } from "@/lib/db/models/MonthlyCategoryPlanDefault";
import { MonthlyCategoryPlanOverrideModel } from "@/lib/db/models/MonthlyCategoryPlanOverride";
import { MonthlyBudgetSummaryDismissalModel } from "@/lib/db/models/MonthlyBudgetSummaryDismissal";
import { WeeklyBudgetOverrideModel } from "@/lib/db/models/WeeklyBudgetOverride";
import { ensureDefaultCategories } from "@/lib/categories/ensure-defaults";
import { ilsToAgorot } from "@/lib/domain/money";
import { buildLiveDashboardSnapshot } from "@/lib/finance/live-dashboard";
import {
  buildMonthlyBudgetSnapshot,
  getPreviousMonthBudgetSummary,
  resolveMonthlyCategoryPlan,
} from "@/lib/finance/monthly-budget-service";
import { touchMonthlyCategoryConfigLock } from "@/lib/finance/monthly-config-lock";
import {
  MONTHLY_SCENARIO_A,
  MONTHLY_SCENARIO_B,
} from "@/lib/finance/monthly-budget-core";
import { buildWeeklyBudgetSnapshot } from "@/lib/finance/weekly-budget-service";
import {
  connectIntegrationDatabase,
  disconnectIntegrationDatabase,
} from "@/test/integration-db";

const suffix = `cp42_${Date.now().toString(36)}`;
const username = `qa_cp42_${suffix}`;
let householdId = "";
const MONTH = "2027-03";
const WEEK = "2027-03-07";

let expenseCatId = "";
let savingsCatId = "";
let investCatId = "";
let unbudgetedExpenseCatId = "";

function resetMongooseCache() {
  global.mongooseCache = { conn: null, promise: null };
}

function hid() {
  return new mongoose.Types.ObjectId(householdId);
}

describe("CP4.2 integration (MONGODB_URI_TEST → faclis_test)", () => {
  beforeAll(async () => {
    getTestMongoUri();
    process.env.FACLIS_INTEGRATION_TEST = "1";
    process.env.AUTH_SECRET =
      process.env.AUTH_SECRET ??
      "integration-test-auth-secret-32chars-min!!";
    resetMongooseCache();
    await connectIntegrationDatabase();
    expect(mongoose.connection.db?.databaseName).toBe(FACLIS_TEST_DB_NAME);
    expect(mongoose.connection.db?.databaseName).not.toBe(FACLIS_DB_NAME);

    const reg = await registerPersonalWorkspace({
      username,
      password: "TestPass123!",
      firstName: "חודשי",
      lastName: "תקציב",
    });
    expect(reg.ok).toBe(true);
    if (!reg.ok) throw new Error("register failed");
    householdId = reg.householdId;
    await ensureDefaultCategories(householdId);

    const expenseCat = await CategoryModel.findOne({
      householdId: hid(),
      kinds: "expense",
      archived: false,
    });
    const savingsCat = await CategoryModel.findOne({
      householdId: hid(),
      kinds: "savings",
      archived: false,
    });
    const investCat = await CategoryModel.findOne({
      householdId: hid(),
      kinds: "investment",
      archived: false,
    });
    const expenseCat2 = await CategoryModel.findOne({
      householdId: hid(),
      kinds: "expense",
      archived: false,
      _id: { $ne: expenseCat?._id },
    });
    if (!expenseCat || !savingsCat || !investCat || !expenseCat2) {
      throw new Error("missing categories");
    }
    expenseCatId = String(expenseCat._id);
    savingsCatId = String(savingsCat._id);
    investCatId = String(investCat._id);
    unbudgetedExpenseCatId = String(expenseCat2._id);

    await MonthlyCategoryPlanDefaultModel.create([
      {
        householdId: hid(),
        categoryId: expenseCat._id,
        amountAgorot: MONTHLY_SCENARIO_A.budget,
        effectiveFromMonthKey: "2027-01",
        enabled: true,
      },
      {
        householdId: hid(),
        categoryId: savingsCat._id,
        amountAgorot: ilsToAgorot(1000),
        effectiveFromMonthKey: "2027-01",
        enabled: true,
      },
      {
        householdId: hid(),
        categoryId: investCat._id,
        amountAgorot: ilsToAgorot(500),
        effectiveFromMonthKey: "2027-01",
        enabled: true,
      },
    ]);

    await MonthlyCategoryPlanOverrideModel.create({
      householdId: hid(),
      categoryId: expenseCat._id,
      monthKey: MONTH,
      amountAgorot: MONTHLY_SCENARIO_B.budget,
      enabled: true,
    });

    await WeeklyBudgetOverrideModel.create({
      householdId: hid(),
      weekSundayISO: WEEK,
      budgetAgorot: ilsToAgorot(2000),
    });

    await TransactionModel.create([
      {
        householdId: hid(),
        kind: "expense",
        amountAgorot: MONTHLY_SCENARIO_A.expense,
        description: "Feb food",
        categoryId: expenseCat._id,
        effectiveDateISO: "2027-02-14",
      },
      {
        householdId: hid(),
        kind: "expense",
        amountAgorot: MONTHLY_SCENARIO_A.expense,
        description: "March food",
        categoryId: expenseCat._id,
        effectiveDateISO: "2027-03-15",
        weeklyBudgetId: WEEK,
      },
      {
        householdId: hid(),
        kind: "savings",
        amountAgorot: ilsToAgorot(750),
        description: "March savings",
        categoryId: savingsCat._id,
        effectiveDateISO: "2027-03-10",
        weeklyBudgetId: WEEK,
      },
      {
        householdId: hid(),
        kind: "investment",
        amountAgorot: ilsToAgorot(500),
        description: "March invest",
        categoryId: investCat._id,
        effectiveDateISO: "2027-03-12",
        weeklyBudgetId: WEEK,
      },
      {
        householdId: hid(),
        kind: "expense",
        amountAgorot: ilsToAgorot(200),
        description: "Unbudgeted",
        categoryId: expenseCat2._id,
        effectiveDateISO: "2027-03-20",
      },
    ]);
  }, 120_000);

  afterAll(async () => {
    await UserModel.deleteMany({ username });
    if (householdId) {
      const oid = hid();
      await HouseholdModel.deleteMany({ _id: oid });
      await TransactionModel.deleteMany({ householdId: oid });
      await CategoryModel.deleteMany({ householdId: oid });
      await MonthlyCategoryPlanDefaultModel.deleteMany({ householdId: oid });
      await MonthlyCategoryPlanOverrideModel.deleteMany({ householdId: oid });
      await MonthlyBudgetSummaryDismissalModel.deleteMany({ householdId: oid });
      await WeeklyBudgetOverrideModel.deleteMany({ householdId: oid });
    }
    await disconnectIntegrationDatabase();
  });

  it("Scenario A — expense budget 69.44% within (February default month)", async () => {
    const snap = await buildMonthlyBudgetSnapshot(householdId, "2027-02");
    const row = snap.expenseCategories.find(
      (c) => c.categoryId === expenseCatId,
    );
    expect(row?.metrics.remainingAgorot).toBe(ilsToAgorot(550));
    expect(row?.metrics.utilizationPercent).toBeCloseTo(69.44, 2);
    expect(row?.metrics.status).toBe("within");
  });

  it("Scenario B — March override approaching / exceeded after mutation", async () => {
    await TransactionModel.updateMany(
      {
        householdId: hid(),
        categoryId: new mongoose.Types.ObjectId(expenseCatId),
        effectiveDateISO: "2027-03-15",
      },
      { amountAgorot: MONTHLY_SCENARIO_B.expense700 },
    );
    let snap = await buildMonthlyBudgetSnapshot(householdId, MONTH);
    const row = snap.expenseCategories.find(
      (c) => c.categoryId === expenseCatId,
    );
    expect(row?.metrics.utilizationPercent).toBe(87.5);
    expect(row?.metrics.status).toBe("approaching");

    await TransactionModel.updateMany(
      {
        householdId: hid(),
        categoryId: new mongoose.Types.ObjectId(expenseCatId),
        effectiveDateISO: "2027-03-15",
      },
      { amountAgorot: MONTHLY_SCENARIO_B.expense950 },
    );
    snap = await buildMonthlyBudgetSnapshot(householdId, MONTH);
    const row2 = snap.expenseCategories.find(
      (c) => c.categoryId === expenseCatId,
    );
    expect(row2?.metrics.remainingAgorot).toBe(ilsToAgorot(-150));
    expect(row2?.metrics.status).toBe("exceeded");
  });

  it("Scenario C — savings goal 75% then achieved", async () => {
    const snap = await buildMonthlyBudgetSnapshot(householdId, MONTH);
    const goal = snap.savingsGoals[0];
    expect(goal.metrics.remainingToGoalAgorot).toBe(ilsToAgorot(250));
    expect(goal.metrics.completionPercent).toBe(75);

    await TransactionModel.updateOne(
      { householdId: hid(), kind: "savings", effectiveDateISO: "2027-03-10" },
      { amountAgorot: ilsToAgorot(1200) },
    );
    const snap2 = await buildMonthlyBudgetSnapshot(householdId, MONTH);
    expect(snap2.savingsGoals[0].metrics.completionPercent).toBe(120);
    expect(snap2.savingsGoals[0].metrics.achieved).toBe(true);
  });

  it("Scenario D — investment goal 100%", async () => {
    const snap = await buildMonthlyBudgetSnapshot(householdId, MONTH);
    expect(snap.investmentGoals[0].metrics.completionPercent).toBe(100);
    expect(snap.investmentGoals[0].metrics.achieved).toBe(true);
  });

  it("Scenario E — weekly and monthly both count 300 without duplicating totals", async () => {
    const beforeLive = await buildLiveDashboardSnapshot(householdId, MONTH);
    const beforeWeekly = await buildWeeklyBudgetSnapshot(householdId, WEEK);
    const beforeMonthly = await buildMonthlyBudgetSnapshot(householdId, MONTH);
    const beforeExpenseActual =
      beforeMonthly.expenseOverview.actualInBudgetedAgorot;

    await TransactionModel.create({
      householdId: hid(),
      kind: "expense",
      amountAgorot: ilsToAgorot(300),
      description: "Dual budget",
      categoryId: new mongoose.Types.ObjectId(expenseCatId),
      effectiveDateISO: "2027-03-18",
      weeklyBudgetId: WEEK,
    });

    const afterWeekly = await buildWeeklyBudgetSnapshot(householdId, WEEK);
    const afterMonthly = await buildMonthlyBudgetSnapshot(householdId, MONTH);
    const afterLive = await buildLiveDashboardSnapshot(householdId, MONTH);

    expect(afterWeekly.metrics.consumedAgorot - beforeWeekly.metrics.consumedAgorot).toBe(
      ilsToAgorot(300),
    );
    expect(
      afterMonthly.expenseOverview.actualInBudgetedAgorot - beforeExpenseActual,
    ).toBe(ilsToAgorot(300));
    expect(afterLive.totals.expense - beforeLive.totals.expense).toBe(
      ilsToAgorot(300),
    );
    expect(afterLive.totals.availableAgorot - beforeLive.totals.availableAgorot).toBe(
      -ilsToAgorot(300),
    );
  });

  it("Scenario F — hybrid historical preservation", async () => {
    const feb = await resolveMonthlyCategoryPlan(
      householdId,
      expenseCatId,
      "2027-02",
    );
    expect(feb.configured && feb.amountAgorot).toBe(MONTHLY_SCENARIO_A.budget);

    const mar = await resolveMonthlyCategoryPlan(
      householdId,
      expenseCatId,
      MONTH,
    );
    expect(mar.configured && mar.source).toBe("override");

    await MonthlyCategoryPlanDefaultModel.create({
      householdId: hid(),
      categoryId: new mongoose.Types.ObjectId(expenseCatId),
      amountAgorot: ilsToAgorot(9999),
      effectiveFromMonthKey: "2027-04",
      enabled: true,
    });
    const apr = await resolveMonthlyCategoryPlan(
      householdId,
      expenseCatId,
      "2027-04",
    );
    expect(apr.configured && apr.amountAgorot).toBe(ilsToAgorot(9999));
    const febAgain = await resolveMonthlyCategoryPlan(
      householdId,
      expenseCatId,
      "2027-02",
    );
    expect(febAgain.configured && febAgain.amountAgorot).toBe(
      MONTHLY_SCENARIO_A.budget,
    );

    await MonthlyCategoryPlanOverrideModel.deleteOne({
      householdId: hid(),
      categoryId: new mongoose.Types.ObjectId(expenseCatId),
      monthKey: MONTH,
    });
    const marDefault = await resolveMonthlyCategoryPlan(
      householdId,
      expenseCatId,
      MONTH,
    );
    expect(marDefault.configured && marDefault.source).toBe("default");
  });

  it("Scenario G — transaction lifecycle updates snapshot", async () => {
    const tx = await TransactionModel.create({
      householdId: hid(),
      kind: "expense",
      amountAgorot: ilsToAgorot(50),
      description: "lifecycle",
      categoryId: new mongoose.Types.ObjectId(unbudgetedExpenseCatId),
      effectiveDateISO: "2027-03-21",
    });
    let snap = await buildMonthlyBudgetSnapshot(householdId, MONTH);
    expect(snap.expenseOverview.unbudgetedExpenseAgorot).toBeGreaterThanOrEqual(
      ilsToAgorot(250),
    );

    await TransactionModel.updateOne(
      { _id: tx._id },
      { categoryId: new mongoose.Types.ObjectId(expenseCatId) },
    );
    snap = await buildMonthlyBudgetSnapshot(householdId, MONTH);
    const row = snap.expenseCategories.find(
      (c) => c.categoryId === expenseCatId,
    );
    expect(row?.metrics.actualAgorot).toBeGreaterThanOrEqual(ilsToAgorot(1000));

    await CategoryModel.updateOne(
      { _id: new mongoose.Types.ObjectId(expenseCatId) },
      { nameHe: "שם חדש" },
    );
    snap = await buildMonthlyBudgetSnapshot(householdId, MONTH);
    expect(
      snap.expenseCategories.find((c) => c.categoryId === expenseCatId)
        ?.nameHe,
    ).toBe("שם חדש");

    await TransactionModel.deleteOne({ _id: tx._id });
  });

  it("Scenario H — previous month summary and dismissal", async () => {
    const todayInApril = "2027-04-05";
    let summary = await getPreviousMonthBudgetSummary(
      householdId,
      todayInApril,
    );
    expect(summary).not.toBeNull();
    expect(summary?.sourceMonthKey).toBe("2027-03");

    await MonthlyBudgetSummaryDismissalModel.create({
      householdId: hid(),
      sourceMonthKey: "2027-03",
    });
    summary = await getPreviousMonthBudgetSummary(householdId, todayInApril);
    expect(summary).toBeNull();

    const snapBefore = await buildMonthlyBudgetSnapshot(householdId, MONTH);
    await MonthlyBudgetSummaryDismissalModel.deleteMany({ householdId: hid() });
    await getPreviousMonthBudgetSummary(householdId, todayInApril);
    const snapAfter = await buildMonthlyBudgetSnapshot(householdId, MONTH);
    expect(snapAfter.expenseOverview.totalBudgetAgorot).toBe(
      snapBefore.expenseOverview.totalBudgetAgorot,
    );
  });

  it("concurrent month override mutations — one override document", async () => {
    const catOid = new mongoose.Types.ObjectId(expenseCatId);
  const month = "2027-05";
    async function upsertOverride(amount: number) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          await touchMonthlyCategoryConfigLock(
            householdId,
            expenseCatId,
            session,
          );
          await MonthlyCategoryPlanOverrideModel.findOneAndUpdate(
            {
              householdId: hid(),
              categoryId: catOid,
              monthKey: month,
            },
            {
              householdId: hid(),
              categoryId: catOid,
              monthKey: month,
              amountAgorot: amount,
              enabled: true,
            },
            { upsert: true, session },
          );
        });
      } finally {
        await session.endSession();
      }
    }
    await Promise.all([
      upsertOverride(ilsToAgorot(100)),
      upsertOverride(ilsToAgorot(200)),
      upsertOverride(ilsToAgorot(300)),
    ]);
    const count = await MonthlyCategoryPlanOverrideModel.countDocuments({
      householdId: hid(),
      categoryId: catOid,
      monthKey: month,
    });
    expect(count).toBe(1);
    const resolved = await resolveMonthlyCategoryPlan(
      householdId,
      expenseCatId,
      month,
    );
    expect(resolved.configured && resolved.amountAgorot).toBeGreaterThan(0);
  });

  it("unbudgeted expenses tracked separately", async () => {
    const snap = await buildMonthlyBudgetSnapshot(householdId, MONTH);
    expect(snap.expenseOverview.unbudgetedExpenseAgorot).toBeGreaterThanOrEqual(
      ilsToAgorot(200),
    );
  });
});