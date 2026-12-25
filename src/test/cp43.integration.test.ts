import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { registerPersonalWorkspace } from "@/lib/auth/register-user";
import { FACLIS_DB_NAME, FACLIS_TEST_DB_NAME, getTestMongoUri } from "@/lib/db/config";
import { HouseholdModel } from "@/lib/db/models/Household";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { UserModel } from "@/lib/db/models/User";
import { CategoryModel } from "@/lib/db/models/Category";
import { RecurringTransactionModel } from "@/lib/db/models/RecurringTransaction";
import { RecurringOccurrenceModel } from "@/lib/db/models/RecurringOccurrence";
import { WeeklyBudgetWeekLockModel } from "@/lib/db/models/WeeklyBudgetWeekLock";
import { ensureDefaultCategories } from "@/lib/categories/ensure-defaults";
import { ilsToAgorot, type Agorot } from "@/lib/domain/money";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import { weekSundayContaining } from "@/lib/dates/israel-week";
import { buildLiveDashboardSnapshot } from "@/lib/finance/live-dashboard";
import { buildMonthlyBudgetSnapshot } from "@/lib/finance/monthly-budget-service";
import { buildWeeklyBudgetSnapshot } from "@/lib/finance/weekly-budget-service";
import type { RecurringInput } from "@/lib/finance/recurring-input";
import {
  approveOccurrence,
  buildRecurringSnapshot,
  cancelRecurring,
  createRecurring,
  pauseRecurring,
  processDueRecurringOccurrences,
  resumeRecurring,
  skipNextRecurring,
  skipOccurrence,
  updateRecurring,
} from "@/lib/finance/recurring-service";
import {
  connectIntegrationDatabase,
  disconnectIntegrationDatabase,
} from "@/test/integration-db";

const suffix = `cp43_${Date.now().toString(36)}`;
const usernameA = `qa_cp43a_${suffix}`;
const usernameB = `qa_cp43b_${suffix}`;
let hhA = "";
let hhB = "";
const cats: Record<string, Partial<Record<TransactionKind, string>>> = {};

function resetMongooseCache() {
  global.mongooseCache = { conn: null, promise: null };
}

function oid(id: string) {
  return new mongoose.Types.ObjectId(id);
}

async function categoryFor(householdId: string, kind: TransactionKind): Promise<string> {
  const c = await CategoryModel.findOne({
    householdId: oid(householdId),
    kinds: kind,
    archived: false,
  }).lean();
  if (!c) throw new Error(`missing ${kind} category`);
  return String(c._id);
}

function input(
  householdId: string,
  overrides: Partial<RecurringInput> & Pick<RecurringInput, "startDateISO">,
): RecurringInput {
  const kind = overrides.kind ?? "expense";
  return {
    kind,
    description: "בדיקת קבועה",
    categoryId: cats[householdId][kind]!,
    amountAgorot: ilsToAgorot(100),
    frequency: "monthly",
    weekday: null,
    dayOfMonth: Number(overrides.startDateISO.slice(8, 10)),
    registrationMode: "automatic",
    weeklyBudgetEnabled: false,
    ...overrides,
  };
}

async function create(householdId: string, inp: RecurringInput, todayISO: string) {
  const res = await createRecurring(householdId, inp, todayISO);
  if (!res.ok) throw new Error(res.errorHe);
  return res.id;
}

async function txFor(recurringId: string) {
  const occ = await RecurringOccurrenceModel.find({ recurringId: oid(recurringId) }).lean();
  const ids = occ.map((o) => o._id);
  return TransactionModel.find({ recurringOccurrenceId: { $in: ids } })
    .sort({ effectiveDateISO: 1 })
    .lean();
}

async function occurrencesFor(recurringId: string) {
  return RecurringOccurrenceModel.find({ recurringId: oid(recurringId) })
    .sort({ scheduledDateISO: 1 })
    .lean();
}

describe("CP4.3 recurring transactions (MONGODB_URI_TEST → faclis_test)", () => {
  beforeAll(async () => {
    getTestMongoUri();
    process.env.FACLIS_INTEGRATION_TEST = "1";
    process.env.AUTH_SECRET =
      process.env.AUTH_SECRET ?? "integration-test-auth-secret-32chars-min!!";
    resetMongooseCache();
    await connectIntegrationDatabase();
    expect(mongoose.connection.db?.databaseName).toBe(FACLIS_TEST_DB_NAME);
    expect(mongoose.connection.db?.databaseName).not.toBe(FACLIS_DB_NAME);

    for (const [username, set] of [
      [usernameA, (id: string) => (hhA = id)],
      [usernameB, (id: string) => (hhB = id)],
    ] as const) {
      const reg = await registerPersonalWorkspace({
        username,
        password: "TestPass123!",
        firstName: "קבועות",
        lastName: "בדיקה",
      });
      if (!reg.ok) throw new Error("register failed");
      set(reg.householdId);
      await ensureDefaultCategories(reg.householdId);
      cats[reg.householdId] = {
        income: await categoryFor(reg.householdId, "income"),
        expense: await categoryFor(reg.householdId, "expense"),
        savings: await categoryFor(reg.householdId, "savings"),
        investment: await categoryFor(reg.householdId, "investment"),
      };
    }
  });

  afterAll(async () => {
    await UserModel.deleteMany({ username: { $in: [usernameA, usernameB] } });
    for (const id of [hhA, hhB].filter(Boolean)) {
      const h = oid(id);
      await HouseholdModel.deleteMany({ _id: h });
      await TransactionModel.deleteMany({ householdId: h });
      await CategoryModel.deleteMany({ householdId: h });
      await RecurringTransactionModel.deleteMany({ householdId: h });
      await RecurringOccurrenceModel.deleteMany({ householdId: h });
      await WeeklyBudgetWeekLockModel.deleteMany({ householdId: h });
    }
    await disconnectIntegrationDatabase();
  });

  it("automatic creation with catch-up uses scheduled dates and month-end clamping", async () => {
    const id = await create(
      hhA,
      input(hhA, { startDateISO: "2026-01-31", dayOfMonth: 31, description: "שכירות" }),
      "2026-04-15",
    );
    const txs = await txFor(id);
    expect(txs.map((t) => t.effectiveDateISO)).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
    ]);
    expect(txs.every((t) => t.amountAgorot === ilsToAgorot(100))).toBe(true);

    await processDueRecurringOccurrences(hhA, "2026-04-15");
    expect(await txFor(id)).toHaveLength(3);

    const cfg = await RecurringTransactionModel.findById(id).lean();
    expect(cfg?.nextOccurrenceDateISO).toBe("2026-04-30");
  });

  it("never generates occurrences after today or before start", async () => {
    const id = await create(
      hhA,
      input(hhA, { startDateISO: "2026-05-20", dayOfMonth: 20 }),
      "2026-05-19",
    );
    expect(await occurrencesFor(id)).toHaveLength(0);
    await processDueRecurringOccurrences(hhA, "2026-05-20");
    expect((await txFor(id)).map((t) => t.effectiveDateISO)).toEqual(["2026-05-20"]);
  });

  it("concurrent processing produces each occurrence at most once", async () => {
    const id = await create(
      hhA,
      input(hhA, {
        startDateISO: "2026-02-01",
        frequency: "weekly",
        weekday: 0,
        dayOfMonth: null,
        description: "שבועי מקבילי",
      }),
      "2026-01-01",
    );
    await Promise.all(
      Array.from({ length: 5 }, () => processDueRecurringOccurrences(hhA, "2026-03-01")),
    );
    const txs = await txFor(id);
    expect(txs.map((t) => t.effectiveDateISO)).toEqual([
      "2026-02-01",
      "2026-02-08",
      "2026-02-15",
      "2026-02-22",
      "2026-03-01",
    ]);
    expect(await occurrencesFor(id)).toHaveLength(5);
  });

  it("manual approval: pending excluded from totals, adjusted amount, single approval", async () => {
    const before = await buildLiveDashboardSnapshot(hhA, "2026-06");
    const id = await create(
      hhA,
      input(hhA, {
        kind: "income",
        startDateISO: "2026-06-10",
        dayOfMonth: 10,
        registrationMode: "manual",
        amountAgorot: ilsToAgorot(1000),
        description: "משכורת",
      }),
      "2026-07-20",
    );
    const occ = await occurrencesFor(id);
    expect(occ.map((o) => [o.scheduledDateISO, o.status])).toEqual([
      ["2026-06-10", "pending"],
      ["2026-07-10", "pending"],
    ]);
    expect(await txFor(id)).toHaveLength(0);
    const afterPending = await buildLiveDashboardSnapshot(hhA, "2026-06");
    expect(afterPending.totals.income).toBe(before.totals.income);

    const approved = await approveOccurrence(hhA, String(occ[0]._id), {
      amountAgorot: ilsToAgorot(1234.5),
      categoryId: cats[hhA].income!,
    });
    expect(approved.ok).toBe(true);
    const txs = await txFor(id);
    expect(txs).toHaveLength(1);
    expect(txs[0].amountAgorot).toBe(123450);
    expect(txs[0].effectiveDateISO).toBe("2026-06-10");
    const cfg = await RecurringTransactionModel.findById(id).lean();
    expect(cfg?.amountAgorot).toBe(ilsToAgorot(1000));
    const afterApproval = await buildLiveDashboardSnapshot(hhA, "2026-06");
    expect(afterApproval.totals.income - before.totals.income).toBe(123450);

    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        approveOccurrence(hhA, String(occ[1]._id), {
          amountAgorot: ilsToAgorot(1000),
          categoryId: cats[hhA].income!,
        }),
      ),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await txFor(id)).toHaveLength(2);

    const again = await approveOccurrence(hhA, String(occ[0]._id), {
      amountAgorot: ilsToAgorot(1),
      categoryId: cats[hhA].income!,
    });
    expect(again.ok).toBe(false);
  });

  it("skipping a pending occurrence creates no transaction and blocks approval", async () => {
    const id = await create(
      hhA,
      input(hhA, {
        startDateISO: "2026-08-03",
        dayOfMonth: 3,
        registrationMode: "manual",
      }),
      "2026-08-04",
    );
    const [occ] = await occurrencesFor(id);
    expect((await skipOccurrence(hhA, String(occ._id))).ok).toBe(true);
    expect((await skipOccurrence(hhA, String(occ._id))).ok).toBe(false);
    const approve = await approveOccurrence(hhA, String(occ._id), {
      amountAgorot: ilsToAgorot(100),
      categoryId: cats[hhA].expense!,
    });
    expect(approve.ok).toBe(false);
    expect(await txFor(id)).toHaveLength(0);
  });

  it("pause stops occurrences; resume does not backfill the paused period", async () => {
    const id = await create(
      hhA,
      input(hhA, {
        startDateISO: "2026-07-05",
        frequency: "weekly",
        weekday: 0,
        dayOfMonth: null,
      }),
      "2026-07-12",
    );
    expect(await txFor(id)).toHaveLength(2);
    expect((await pauseRecurring(hhA, id, "2026-07-13")).ok).toBe(true);
    await processDueRecurringOccurrences(hhA, "2026-08-01");
    expect(await txFor(id)).toHaveLength(2);

    expect((await resumeRecurring(hhA, id, "2026-08-01")).ok).toBe(true);
    const cfg = await RecurringTransactionModel.findById(id).lean();
    expect(cfg?.nextOccurrenceDateISO).toBe("2026-08-02");
    expect(await txFor(id)).toHaveLength(2);
    await processDueRecurringOccurrences(hhA, "2026-08-02");
    expect((await txFor(id)).map((t) => t.effectiveDateISO)).toEqual([
      "2026-07-05",
      "2026-07-12",
      "2026-08-02",
    ]);
  });

  it("skip next is idempotent and the skipped date never registers", async () => {
    const id = await create(
      hhA,
      input(hhA, { startDateISO: "2026-10-12", dayOfMonth: 12 }),
      "2026-10-01",
    );
    const first = await skipNextRecurring(hhA, id, "2026-10-12", "2026-10-01");
    const second = await skipNextRecurring(hhA, id, "2026-10-12", "2026-10-01");
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    await processDueRecurringOccurrences(hhA, "2026-11-12");
    const occ = await occurrencesFor(id);
    expect(occ.map((o) => [o.scheduledDateISO, o.status])).toEqual([
      ["2026-10-12", "skipped"],
      ["2026-11-12", "registered"],
    ]);
    expect((await txFor(id)).map((t) => t.effectiveDateISO)).toEqual(["2026-11-12"]);
  });

  it("cancel stops future occurrences, keeps history and pending occurrences", async () => {
    const auto = await create(
      hhA,
      input(hhA, { startDateISO: "2026-03-05", dayOfMonth: 5 }),
      "2026-04-06",
    );
    const manual = await create(
      hhA,
      input(hhA, { startDateISO: "2026-03-06", dayOfMonth: 6, registrationMode: "manual" }),
      "2026-03-07",
    );
    expect((await cancelRecurring(hhA, auto)).ok).toBe(true);
    expect((await cancelRecurring(hhA, manual)).ok).toBe(true);
    expect((await cancelRecurring(hhA, auto)).ok).toBe(false);
    await processDueRecurringOccurrences(hhA, "2026-06-30");
    expect(await txFor(auto)).toHaveLength(2);
    expect(await occurrencesFor(manual)).toHaveLength(1);

    const snap = await buildRecurringSnapshot(hhA, "2026-03", "2026-06-30");
    expect(snap.configs.some((c) => c.id === auto || c.id === manual)).toBe(false);
    expect(snap.pending.some((p) => p.recurringId === manual)).toBe(true);
  });

  it("editing affects future occurrences only", async () => {
    const id = await create(
      hhA,
      input(hhA, { startDateISO: "2026-09-01", dayOfMonth: 1 }),
      "2026-10-15",
    );
    const res = await updateRecurring(
      hhA,
      id,
      input(hhA, { startDateISO: "2026-09-01", dayOfMonth: 1, amountAgorot: ilsToAgorot(250) }),
      "2026-10-15",
    );
    expect(res.ok).toBe(true);
    await processDueRecurringOccurrences(hhA, "2026-11-01");
    expect((await txFor(id)).map((t) => [t.effectiveDateISO, t.amountAgorot])).toEqual([
      ["2026-09-01", ilsToAgorot(100)],
      ["2026-10-01", ilsToAgorot(100)],
      ["2026-11-01", ilsToAgorot(250)],
    ]);
  });

  it("integrates with monthly and weekly budgets using the occurrence date", async () => {
    const expenseCat = cats[hhB].expense!;
    const monthlyBefore = await buildMonthlyBudgetSnapshot(hhB, "2026-09");
    const rowBefore = monthlyBefore.expenseCategories.find((c) => c.categoryId === expenseCat);
    const week = weekSundayContaining("2026-09-09");
    const weeklyBefore = await buildWeeklyBudgetSnapshot(hhB, week, "2026-09-20");

    const id = await create(
      hhB,
      input(hhB, {
        startDateISO: "2026-09-09",
        dayOfMonth: 9,
        weeklyBudgetEnabled: true,
        amountAgorot: ilsToAgorot(80),
      }),
      "2026-09-20",
    );
    const [tx] = await txFor(id);
    expect(tx.weeklyBudgetId).toBe(week);
    expect(week).toBe("2026-09-06");

    const weeklyAfter = await buildWeeklyBudgetSnapshot(hhB, week, "2026-09-20");
    expect(weeklyAfter.assignedConsumptionAgorot - weeklyBefore.assignedConsumptionAgorot).toBe(
      ilsToAgorot(80),
    );
    const monthlyAfter = await buildMonthlyBudgetSnapshot(hhB, "2026-09");
    const rowAfter = monthlyAfter.expenseCategories.find((c) => c.categoryId === expenseCat);
    expect((rowAfter?.metrics.actualAgorot ?? 0) - (rowBefore?.metrics.actualAgorot ?? 0)).toBe(
      ilsToAgorot(80),
    );
  });

  it("expected monthly amounts follow the schedule and exclude skipped dates", async () => {
    const id = await create(
      hhB,
      input(hhB, {
        startDateISO: "2026-10-04",
        frequency: "weekly",
        weekday: 0,
        dayOfMonth: null,
        kind: "savings",
        amountAgorot: ilsToAgorot(50),
      }),
      "2026-10-15",
    );
    const snap = await buildRecurringSnapshot(hhB, "2026-10", "2026-10-15");
    expect(snap.expected.savings).toBe(ilsToAgorot(200));
    expect((await skipNextRecurring(hhB, id, "2026-10-18", "2026-10-15")).ok).toBe(true);
    const afterSkip = await buildRecurringSnapshot(hhB, "2026-10", "2026-10-15");
    expect(afterSkip.expected.savings).toBe(ilsToAgorot(150));
    const live = await buildLiveDashboardSnapshot(hhB, "2026-10");
    expect(live.totals.savings).toBe(ilsToAgorot(100));
  });

  it("enforces workspace isolation", async () => {
    const id = await create(
      hhA,
      input(hhA, { startDateISO: "2026-11-02", dayOfMonth: 2, registrationMode: "manual" }),
      "2026-11-03",
    );
    const [occ] = await occurrencesFor(id);
    expect((await pauseRecurring(hhB, id, "2026-11-03")).ok).toBe(false);
    expect((await cancelRecurring(hhB, id)).ok).toBe(false);
    expect((await skipOccurrence(hhB, String(occ._id))).ok).toBe(false);
    const crossApprove = await approveOccurrence(hhB, String(occ._id), {
      amountAgorot: ilsToAgorot(1) as Agorot,
      categoryId: cats[hhB].expense!,
    });
    expect(crossApprove.ok).toBe(false);
    const crossCategory = await createRecurring(
      hhB,
      { ...input(hhB, { startDateISO: "2026-11-02" }), categoryId: cats[hhA].expense! },
      "2026-11-03",
    );
    expect(crossCategory.ok).toBe(false);
    expect((await occurrencesFor(id))[0].status).toBe("pending");
  });

  it("archived category holds automatic occurrences for review instead of registering", async () => {
    const cat = await CategoryModel.create({
      householdId: oid(hhA),
      nameHe: `ארכיון ${suffix}`,
      iconKey: "circle",
      color: "#94A3B8",
      kinds: ["expense"],
      archived: false,
    });
    const id = await create(
      hhA,
      input(hhA, { startDateISO: "2026-12-01", dayOfMonth: 1, categoryId: String(cat._id) }),
      "2026-11-30",
    );
    await CategoryModel.updateOne({ _id: cat._id }, { $set: { archived: true } });
    await processDueRecurringOccurrences(hhA, "2026-12-01");
    const [occ] = await occurrencesFor(id);
    expect(occ.status).toBe("pending");
    expect(occ.issue).toBe("category_unavailable");
    expect(await txFor(id)).toHaveLength(0);

    const withArchived = await approveOccurrence(hhA, String(occ._id), {
      amountAgorot: ilsToAgorot(100),
      categoryId: String(cat._id),
    });
    expect(withArchived.ok).toBe(false);
    const withActive = await approveOccurrence(hhA, String(occ._id), {
      amountAgorot: ilsToAgorot(100),
      categoryId: cats[hhA].expense!,
    });
    expect(withActive.ok).toBe(true);
    const [tx] = await txFor(id);
    expect(String(tx.categoryId)).toBe(cats[hhA].expense);
  });
});