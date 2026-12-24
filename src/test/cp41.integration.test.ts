import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { registerPersonalWorkspace } from "@/lib/auth/register-user";
import { FACLIS_DB_NAME, FACLIS_TEST_DB_NAME, getTestMongoUri } from "@/lib/db/config";
import { HouseholdModel } from "@/lib/db/models/Household";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { UserModel } from "@/lib/db/models/User";
import { WeeklyBudgetDefaultModel } from "@/lib/db/models/WeeklyBudgetDefault";
import { WeeklyBudgetOverrideModel } from "@/lib/db/models/WeeklyBudgetOverride";
import { WeeklyBudgetNotificationDismissalModel } from "@/lib/db/models/WeeklyBudgetNotificationDismissal";
import { CategoryModel } from "@/lib/db/models/Category";
import { ensureDefaultCategories } from "@/lib/categories/ensure-defaults";
import { ilsToAgorot } from "@/lib/domain/money";
import { buildLiveDashboardSnapshot } from "@/lib/finance/live-dashboard";
import {
  buildWeeklyBudgetSnapshot,
  getPreviousWeekPositiveNotification,
  resolveWeeklyBudget,
} from "@/lib/finance/weekly-budget-service";
import { SCENARIO_A } from "@/lib/finance/weekly-budget-core";
import {
  connectIntegrationDatabase,
  disconnectIntegrationDatabase,
} from "@/test/integration-db";

const suffix = `cp41_${Date.now().toString(36)}`;
const username = `qa_cp41_${suffix}`;
let householdId = "";

const WEEK = "2026-12-27";

function resetMongooseCache() {
  global.mongooseCache = { conn: null, promise: null };
}

function hid() {
  return new mongoose.Types.ObjectId(householdId);
}

describe("CP4.1 integration (MONGODB_URI_TEST → faclis_test)", () => {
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
      firstName: "בדיקה",
      lastName: "תקציב",
    });
    expect(reg.ok).toBe(true);
    if (!reg.ok) throw new Error("register failed");
    householdId = reg.householdId;
    await ensureDefaultCategories(householdId);

    await WeeklyBudgetOverrideModel.create({
      householdId: hid(),
      weekSundayISO: WEEK,
      budgetAgorot: SCENARIO_A.budget,
    });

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
    if (!expenseCat || !savingsCat || !investCat) {
      throw new Error("missing categories");
    }

    await TransactionModel.create([
      {
        householdId: hid(),
        kind: "expense",
        amountAgorot: SCENARIO_A.expense,
        description: "A expense",
        categoryId: expenseCat._id,
        effectiveDateISO: "2027-01-02",
        weeklyBudgetId: WEEK,
      },
      {
        householdId: hid(),
        kind: "savings",
        amountAgorot: SCENARIO_A.savings,
        description: "A savings",
        categoryId: savingsCat._id,
        effectiveDateISO: "2026-12-28",
        weeklyBudgetId: WEEK,
      },
      {
        householdId: hid(),
        kind: "investment",
        amountAgorot: SCENARIO_A.investment,
        description: "A invest",
        categoryId: investCat._id,
        effectiveDateISO: "2026-12-29",
        weeklyBudgetId: WEEK,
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
      await WeeklyBudgetDefaultModel.deleteMany({ householdId: oid });
      await WeeklyBudgetOverrideModel.deleteMany({ householdId: oid });
      await WeeklyBudgetNotificationDismissalModel.deleteMany({
        householdId: oid,
      });
    }
    await disconnectIntegrationDatabase();
  });

  it("Scenario A — utilization 70%", async () => {
    const snap = await buildWeeklyBudgetSnapshot(householdId, WEEK);
    expect(snap.metrics.consumedAgorot).toBe(ilsToAgorot(1050));
    expect(snap.metrics.remainingAgorot).toBe(ilsToAgorot(450));
    expect(snap.metrics.utilizationPercent).toBe(70);
  });

  it("Scenario D — Jan effective date in Dec–Jan week, Jan monthly report", async () => {
    const janSnap = await buildLiveDashboardSnapshot(householdId, "2027-01");
    const decSnap = await buildLiveDashboardSnapshot(householdId, "2026-12");
    expect(janSnap.totals.expense).toBeGreaterThanOrEqual(SCENARIO_A.expense);
    expect(decSnap.totals.expense).toBe(0);
  });

  it("Scenario E — default effective dating and zero override", async () => {
    await WeeklyBudgetDefaultModel.create({
      householdId: hid(),
      effectiveFromWeekSunday: "2027-01-04",
      budgetAgorot: ilsToAgorot(2000),
    });
    const historical = await resolveWeeklyBudget(householdId, WEEK);
    expect(historical.configured).toBe(true);
    if (historical.configured) {
      expect(historical.budgetAgorot).toBe(SCENARIO_A.budget);
    }

    const future = await resolveWeeklyBudget(householdId, "2027-01-04");
    expect(future.configured).toBe(true);
    if (future.configured) {
      expect(future.budgetAgorot).toBe(ilsToAgorot(2000));
    }

    await WeeklyBudgetOverrideModel.create({
      householdId: hid(),
      weekSundayISO: "2027-01-11",
      budgetAgorot: 0,
    });
    const zeroWeek = await resolveWeeklyBudget(householdId, "2027-01-11");
    expect(zeroWeek.configured).toBe(true);
    if (zeroWeek.configured) {
      expect(zeroWeek.budgetAgorot).toBe(0);
    }

    const unconfigured = await resolveWeeklyBudget(householdId, "2025-01-05");
    expect(unconfigured.configured).toBe(false);
  });

  it("Scenario F — previous-week notification eligibility", async () => {
    const notify = await getPreviousWeekPositiveNotification(
      householdId,
      "2027-01-04",
    );
    expect(notify).not.toBeNull();
    expect(notify?.remainingAgorot).toBe(ilsToAgorot(450));

    await WeeklyBudgetNotificationDismissalModel.create({
      householdId: hid(),
      sourceWeekSundayISO: WEEK,
    });
    const afterDismiss = await getPreviousWeekPositiveNotification(
      householdId,
      "2027-01-04",
    );
    expect(afterDismiss).toBeNull();
  });

  it("income never assigned to weekly consumption", async () => {
    const incomeCat = await CategoryModel.findOne({
      householdId: hid(),
      kinds: "income",
    });
    await TransactionModel.create({
      householdId: hid(),
      kind: "income",
      amountAgorot: ilsToAgorot(5000),
      description: "salary",
      categoryId: incomeCat!._id,
      effectiveDateISO: "2026-12-28",
      weeklyBudgetId: WEEK,
    });
    const snap = await buildWeeklyBudgetSnapshot(householdId, WEEK);
    expect(snap.metrics.consumedAgorot).toBe(ilsToAgorot(1050));
  });
});