import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { registerPersonalWorkspace } from "@/lib/auth/register-user";
import { FACLIS_DB_NAME, FACLIS_TEST_DB_NAME, getTestMongoUri } from "@/lib/db/config";
import { CategoryModel } from "@/lib/db/models/Category";
import { HouseholdModel } from "@/lib/db/models/Household";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { UserModel } from "@/lib/db/models/User";
import { WeeklyBudgetOverrideModel } from "@/lib/db/models/WeeklyBudgetOverride";
import { WeeklyBudgetNotificationDismissalModel } from "@/lib/db/models/WeeklyBudgetNotificationDismissal";
import { WeeklyBudgetRemainderIdempotencyModel } from "@/lib/db/models/WeeklyBudgetRemainderIdempotency";
import { WeeklyBudgetWeekLockModel } from "@/lib/db/models/WeeklyBudgetWeekLock";
import { ilsToAgorot } from "@/lib/domain/money";
import { SCENARIO_A } from "@/lib/finance/weekly-budget-core";
import {
  buildWeeklyBudgetSnapshot,
  getPreviousWeekPositiveNotification,
} from "@/lib/finance/weekly-budget-service";
import { allocateWeeklyRemainderBalance } from "@/lib/finance/weekly-remainder-allocate";
import { runWeeklyAssignedMutation } from "@/lib/finance/weekly-assigned-mutation";
import { touchWeeklyBudgetWeekLock } from "@/lib/finance/weekly-week-lock";
import { WeeklyBudgetDefaultModel } from "@/lib/db/models/WeeklyBudgetDefault";
import {
  connectIntegrationDatabase,
  disconnectIntegrationDatabase,
} from "@/test/integration-db";

const suffix = `cp41b_${Date.now().toString(36)}`;
const username = `qa_cp41b_${suffix}`;
let householdId = "";
const WEEK = "2026-12-27";

function resetMongooseCache() {
  global.mongooseCache = { conn: null, promise: null };
}

function hid() {
  return new mongoose.Types.ObjectId(householdId);
}

async function seedWeekBaseline() {
  await WeeklyBudgetOverrideModel.findOneAndUpdate(
    { householdId: hid(), weekSundayISO: WEEK },
    {
      householdId: hid(),
      weekSundayISO: WEEK,
      budgetAgorot: SCENARIO_A.budget,
    },
    { upsert: true },
  );
  await WeeklyBudgetRemainderIdempotencyModel.deleteMany({ householdId: hid() });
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
    throw new Error("categories missing");
  }
  await TransactionModel.deleteMany({ householdId: hid(), weeklyBudgetId: WEEK });
  await TransactionModel.create([
    {
      householdId: hid(),
      kind: "expense",
      amountAgorot: SCENARIO_A.expense,
      description: "base expense",
      categoryId: expenseCat._id,
      effectiveDateISO: "2026-12-28",
      weeklyBudgetId: WEEK,
    },
    {
      householdId: hid(),
      kind: "savings",
      amountAgorot: SCENARIO_A.savings,
      description: "base savings",
      categoryId: savingsCat._id,
      effectiveDateISO: "2026-12-28",
      weeklyBudgetId: WEEK,
    },
    {
      householdId: hid(),
      kind: "investment",
      amountAgorot: SCENARIO_A.investment,
      description: "base invest",
      categoryId: investCat._id,
      effectiveDateISO: "2026-12-28",
      weeklyBudgetId: WEEK,
    },
  ]);
  return { expenseCat, savingsCat, investCat };
}

describe("CP4.1B integration (MONGODB_URI_TEST → faclis_test)", () => {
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
      lastName: "מקביל",
    });
    expect(reg.ok).toBe(true);
    if (!reg.ok) throw new Error("register failed");
    householdId = reg.householdId;
  }, 120_000);

  afterAll(async () => {
    await UserModel.deleteMany({ username });
    if (householdId) {
      const oid = hid();
      await HouseholdModel.deleteMany({ _id: oid });
      await TransactionModel.deleteMany({ householdId: oid });
      await CategoryModel.deleteMany({ householdId: oid });
      await WeeklyBudgetOverrideModel.deleteMany({ householdId: oid });
      await WeeklyBudgetNotificationDismissalModel.deleteMany({
        householdId: oid,
      });
      await WeeklyBudgetRemainderIdempotencyModel.deleteMany({
        householdId: oid,
      });
      await WeeklyBudgetWeekLockModel.deleteMany({ householdId: oid });
    }
    await disconnectIntegrationDatabase();
  });

  it("A — full remaining allocation 450 ILS investment", async () => {
    const { investCat } = await seedWeekBaseline();
    const res = await allocateWeeklyRemainderBalance({
      householdId,
      weekSundayISO: WEEK,
      kind: "investment",
      amountAgorot: ilsToAgorot(450),
      description: "allocate remainder",
      categoryId: String(investCat._id),
      effectiveDateISO: "2026-12-28",
      idempotencyKey: `a_${suffix}`,
    });
    expect(res.ok).toBe(true);
    const snap = await buildWeeklyBudgetSnapshot(householdId, WEEK);
    expect(snap.metrics.consumedAgorot).toBe(ilsToAgorot(1500));
    expect(snap.metrics.remainingAgorot).toBe(0);
    const invCount = await TransactionModel.countDocuments({
      householdId: hid(),
      weeklyBudgetId: WEEK,
      kind: "investment",
      description: "allocate remainder",
    });
    expect(invCount).toBe(1);
  });

  it("B — duplicate idempotency key creates one transaction", async () => {
    const { investCat } = await seedWeekBaseline();
    const key = `dup_${suffix}`;
    const input = {
      householdId,
      weekSundayISO: WEEK,
      kind: "investment" as const,
      amountAgorot: ilsToAgorot(450),
      description: "dup alloc",
      categoryId: String(investCat._id),
      effectiveDateISO: "2026-12-28",
      idempotencyKey: key,
    };
    const first = await allocateWeeklyRemainderBalance(input);
    const second = await allocateWeeklyRemainderBalance(input);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (first.ok && second.ok) {
      expect(second.idempotentReplay).toBe(true);
    }
    const count = await TransactionModel.countDocuments({
      householdId: hid(),
      description: "dup alloc",
    });
    expect(count).toBe(1);
  });

  it("C — concurrent 450+450: one succeeds", async () => {
    const { investCat } = await seedWeekBaseline();
    const base = {
      householdId,
      weekSundayISO: WEEK,
      kind: "investment" as const,
      amountAgorot: ilsToAgorot(450),
      categoryId: String(investCat._id),
      effectiveDateISO: "2026-12-28",
    };
    const results = await Promise.all([
      allocateWeeklyRemainderBalance({
        ...base,
        description: "conc-a",
        idempotencyKey: `ca_${suffix}`,
      }),
      allocateWeeklyRemainderBalance({
        ...base,
        description: "conc-b",
        idempotencyKey: `cb_${suffix}`,
      }),
    ]);
    const okCount = results.filter((r) => r.ok).length;
    const rejected = results.filter((r) => !r.ok);
    expect(okCount).toBe(1);
    expect(rejected.length).toBe(1);
    expect(
      rejected[0].ok === false &&
        (rejected[0].code === "AMOUNT_EXCEEDS_REMAINDER" ||
          rejected[0].code === "NO_REMAINDER"),
    ).toBe(true);
    const snap = await buildWeeklyBudgetSnapshot(householdId, WEEK);
    expect(snap.metrics.remainingAgorot).toBe(0);
    expect(
      await TransactionModel.countDocuments({
        householdId: hid(),
        weeklyBudgetId: WEEK,
        kind: "investment",
        description: { $in: ["conc-a", "conc-b"] },
      }),
    ).toBe(1);
  });

  it("D — concurrent partial 300+300: total allocated ≤ 450", async () => {
    const { savingsCat } = await seedWeekBaseline();
    const base = {
      householdId,
      weekSundayISO: WEEK,
      kind: "savings" as const,
      amountAgorot: ilsToAgorot(300),
      categoryId: String(savingsCat._id),
      effectiveDateISO: "2026-12-28",
    };
    await Promise.all([
      allocateWeeklyRemainderBalance({
        ...base,
        description: "part-a",
        idempotencyKey: `pa_${suffix}`,
      }),
      allocateWeeklyRemainderBalance({
        ...base,
        description: "part-b",
        idempotencyKey: `pb_${suffix}`,
      }),
    ]);
    const extra = await TransactionModel.find({
      householdId: hid(),
      weeklyBudgetId: WEEK,
      description: { $in: ["part-a", "part-b"] },
    });
    const sum = extra.reduce((a, t) => a + t.amountAgorot, 0);
    expect(sum).toBeLessThanOrEqual(ilsToAgorot(450));
    expect(extra.length).toBeGreaterThanOrEqual(1);
    expect(extra.length).toBeLessThanOrEqual(2);
    const snap = await buildWeeklyBudgetSnapshot(householdId, WEEK);
    expect(snap.metrics.remainingAgorot).toBeGreaterThanOrEqual(0);
  });

  it("E — concurrent regular expense vs remainder allocation", async () => {
    const { expenseCat, investCat } = await seedWeekBaseline();
    const [allocRes] = await Promise.all([
      allocateWeeklyRemainderBalance({
        householdId,
        weekSundayISO: WEEK,
        kind: "investment",
        amountAgorot: ilsToAgorot(200),
        description: "race alloc",
        categoryId: String(investCat._id),
        effectiveDateISO: "2026-12-28",
        idempotencyKey: `race_${suffix}`,
      }),
      runWeeklyAssignedMutation(householdId, [WEEK], async ({ session }) => {
        await TransactionModel.create(
          [
            {
              householdId: hid(),
              kind: "expense",
              amountAgorot: ilsToAgorot(100),
              description: "race expense",
              categoryId: expenseCat._id,
              effectiveDateISO: "2026-12-28",
              weeklyBudgetId: WEEK,
            },
          ],
          session ? { session } : undefined,
        );
      }),
    ]);
    expect(allocRes.ok).toBe(true);
    const snap = await buildWeeklyBudgetSnapshot(householdId, WEEK);
    expect(snap.metrics.consumedAgorot).toBeLessThanOrEqual(
      ilsToAgorot(1500),
    );
  });

  it("F — deficit after regular expense post-utilization", async () => {
    const { investCat, expenseCat } = await seedWeekBaseline();
    await allocateWeeklyRemainderBalance({
      householdId,
      weekSundayISO: WEEK,
      kind: "investment",
      amountAgorot: ilsToAgorot(450),
      description: "fill",
      categoryId: String(investCat._id),
      effectiveDateISO: "2026-12-28",
      idempotencyKey: `f1_${suffix}`,
    });
    await runWeeklyAssignedMutation(householdId, [WEEK], async ({ session }) => {
      await TransactionModel.create(
        [
          {
            householdId: hid(),
            kind: "expense",
            amountAgorot: ilsToAgorot(200),
            description: "over",
            categoryId: expenseCat._id,
            effectiveDateISO: "2026-12-28",
            weeklyBudgetId: WEEK,
          },
        ],
        session ? { session } : undefined,
      );
    });
    const snap = await buildWeeklyBudgetSnapshot(householdId, WEEK);
    expect(snap.metrics.consumedAgorot).toBe(ilsToAgorot(1700));
    expect(snap.metrics.remainingAgorot).toBe(ilsToAgorot(-200));
    expect(snap.metrics.visualState).toBe("exceeded");
  });

  it("H — concurrent week config change vs remainder allocation", async () => {
    const { investCat } = await seedWeekBaseline();

    async function changeWeekBudgetTransactional() {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          await touchWeeklyBudgetWeekLock(householdId, WEEK, session);
          await WeeklyBudgetOverrideModel.findOneAndUpdate(
            { householdId: hid(), weekSundayISO: WEEK },
            {
              householdId: hid(),
              weekSundayISO: WEEK,
              budgetAgorot: ilsToAgorot(1200),
            },
            { upsert: true, session },
          );
        });
      } finally {
        await session.endSession();
      }
    }

    async function changeDefaultTransactional() {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          await touchWeeklyBudgetWeekLock(householdId, WEEK, session);
          await WeeklyBudgetDefaultModel.create(
            [
              {
                householdId: hid(),
                effectiveFromWeekSunday: WEEK,
                budgetAgorot: ilsToAgorot(1300),
              },
            ],
            { session },
          );
        });
      } finally {
        await session.endSession();
      }
    }

    const allocPromise = allocateWeeklyRemainderBalance({
      householdId,
      weekSundayISO: WEEK,
      kind: "investment",
      amountAgorot: ilsToAgorot(450),
      description: "config race alloc",
      categoryId: String(investCat._id),
      effectiveDateISO: "2026-12-28",
      idempotencyKey: `cfg_race_${suffix}`,
    });

    await Promise.all([
      allocPromise,
      changeWeekBudgetTransactional(),
      changeDefaultTransactional(),
    ]);

    const raceAllocCount = await TransactionModel.countDocuments({
      householdId: hid(),
      weeklyBudgetId: WEEK,
      description: "config race alloc",
    });
    expect(raceAllocCount).toBeLessThanOrEqual(1);

    const snap = await buildWeeklyBudgetSnapshot(householdId, WEEK);
    expect(snap.metrics.budgetAgorot).toBeGreaterThan(0);
    expect(snap.metrics.remainingAgorot).toBe(
      (snap.metrics.budgetAgorot - snap.metrics.consumedAgorot) as typeof snap.metrics.remainingAgorot,
    );
    if (raceAllocCount === 1) {
      expect(snap.metrics.consumedAgorot).toBeGreaterThanOrEqual(
        SCENARIO_A.expense +
          SCENARIO_A.savings +
          SCENARIO_A.investment +
          ilsToAgorot(450),
      );
    }
  });

  it("G — notification partial/full and dismissal", async () => {
    await WeeklyBudgetNotificationDismissalModel.deleteMany({
      householdId: hid(),
      sourceWeekSundayISO: WEEK,
    });
    await seedWeekBaseline();
    const notify = await getPreviousWeekPositiveNotification(
      householdId,
      "2027-01-04",
    );
    expect(notify).not.toBeNull();
    expect(notify?.remainingAgorot).toBe(ilsToAgorot(450));

    const savingsCat = await CategoryModel.findOne({
      householdId: hid(),
      kinds: "savings",
      archived: false,
    });
    if (!savingsCat) throw new Error("no savings cat");
    await allocateWeeklyRemainderBalance({
      householdId,
      weekSundayISO: WEEK,
      kind: "savings",
      amountAgorot: ilsToAgorot(200),
      description: "partial notify",
      categoryId: String(savingsCat._id),
      effectiveDateISO: "2027-01-03",
      idempotencyKey: `g_partial_${suffix}`,
    });
    const still = await getPreviousWeekPositiveNotification(
      householdId,
      "2027-01-04",
    );
    expect(still?.remainingAgorot).toBe(ilsToAgorot(250));

    await allocateWeeklyRemainderBalance({
      householdId,
      weekSundayISO: WEEK,
      kind: "savings",
      amountAgorot: ilsToAgorot(250),
      description: "full notify",
      categoryId: String(savingsCat._id),
      effectiveDateISO: "2027-01-03",
      idempotencyKey: `g_full_${suffix}`,
    });
    const afterFull = await getPreviousWeekPositiveNotification(
      householdId,
      "2027-01-04",
    );
    expect(afterFull).toBeNull();

    await seedWeekBaseline();
    await WeeklyBudgetNotificationDismissalModel.deleteMany({
      householdId: hid(),
      sourceWeekSundayISO: WEEK,
    });
    await dismissOnly();
    const dismissed = await getPreviousWeekPositiveNotification(
      householdId,
      "2027-01-04",
    );
    expect(dismissed).toBeNull();
    const txCountAfterDismiss = await TransactionModel.countDocuments({
      householdId: hid(),
      description: "dismiss-only",
    });
    expect(txCountAfterDismiss).toBe(0);
  });
});

async function dismissOnly() {
  await WeeklyBudgetNotificationDismissalModel.findOneAndUpdate(
    {
      householdId: hid(),
      sourceWeekSundayISO: WEEK,
    },
    {
      householdId: hid(),
      sourceWeekSundayISO: WEEK,
    },
    { upsert: true },
  );
}