import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { registerPersonalWorkspace } from "@/lib/auth/register-user";
import { FACLIS_DB_NAME, FACLIS_TEST_DB_NAME, getTestMongoUri } from "@/lib/db/config";
import { CategoryModel } from "@/lib/db/models/Category";
import { HouseholdModel } from "@/lib/db/models/Household";
import { RecurringOccurrenceModel } from "@/lib/db/models/RecurringOccurrence";
import { RecurringTransactionModel } from "@/lib/db/models/RecurringTransaction";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { UserModel } from "@/lib/db/models/User";
import { WeeklyBudgetWeekLockModel } from "@/lib/db/models/WeeklyBudgetWeekLock";
import { ensureDefaultCategories } from "@/lib/categories/ensure-defaults";
import type { Agorot } from "@/lib/domain/money";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import { createRecurring } from "@/lib/finance/recurring-service";
import type { RecurringInput } from "@/lib/finance/recurring-input";
import { buildReportOverview, syncRecurringForReport } from "@/lib/reports/report-service";
import { resolveReportPeriod, type ResolvedReportPeriod } from "@/lib/reports/report-period";
import {
  connectIntegrationDatabase,
  disconnectIntegrationDatabase,
} from "@/test/integration-db";

const suffix = `cp51_${Date.now().toString(36)}`;
const usernameA = `qa_cp51a_${suffix}`;
const usernameB = `qa_cp51b_${suffix}`;
let hhA = "";
let hhB = "";
const cats: Record<string, Record<TransactionKind, string>> = {};
const TODAY = "2026-06-20";

function oid(id: string) {
  return new mongoose.Types.ObjectId(id);
}

function period(p: string, monthKey: string, from?: string, to?: string): ResolvedReportPeriod {
  const res = resolveReportPeriod({ period: p, from, to, monthKey });
  if (!res.ok) throw new Error(res.errorHe);
  return res.period;
}

async function addTx(householdId: string, kind: TransactionKind, amountAgorot: number, effectiveDateISO: string) {
  await TransactionModel.create({
    householdId: oid(householdId),
    kind,
    amountAgorot,
    description: `cp51 ${kind}`,
    categoryId: oid(cats[householdId][kind]),
    effectiveDateISO,
  });
}

function recurringInput(householdId: string, overrides: Partial<RecurringInput> & Pick<RecurringInput, "startDateISO">): RecurringInput {
  const kind = overrides.kind ?? "expense";
  return {
    kind,
    description: "cp51 קבועה",
    categoryId: cats[householdId][kind],
    amountAgorot: 12345 as Agorot,
    frequency: "monthly",
    weekday: null,
    dayOfMonth: Number(overrides.startDateISO.slice(8, 10)),
    registrationMode: "automatic",
    weeklyBudgetEnabled: false,
    ...overrides,
  };
}

describe("CP5.1 reports overview (MONGODB_URI_TEST → faclis_test)", () => {
  beforeAll(async () => {
    getTestMongoUri();
    process.env.FACLIS_INTEGRATION_TEST = "1";
    process.env.AUTH_SECRET =
      process.env.AUTH_SECRET ?? "integration-test-auth-secret-32chars-min!!";
    global.mongooseCache = { conn: null, promise: null };
    await connectIntegrationDatabase();
    expect(mongoose.connection.db?.databaseName).toBe(FACLIS_TEST_DB_NAME);
    expect(mongoose.connection.db?.databaseName).not.toBe(FACLIS_DB_NAME);

    for (const username of [usernameA, usernameB]) {
      const reg = await registerPersonalWorkspace({
        username,
        password: "TestPass123!",
        firstName: "דוחות",
        lastName: "בדיקה",
      });
      if (!reg.ok) throw new Error("register failed");
      if (username === usernameA) hhA = reg.householdId;
      else hhB = reg.householdId;
      await ensureDefaultCategories(reg.householdId);
      const byKind = {} as Record<TransactionKind, string>;
      for (const kind of ["income", "expense", "savings", "investment"] as const) {
        const c = await CategoryModel.findOne({ householdId: oid(reg.householdId), kinds: kind, archived: false }).lean();
        if (!c) throw new Error(`missing ${kind} category`);
        byKind[kind] = String(c._id);
      }
      cats[reg.householdId] = byKind;
    }

    await addTx(hhA, "income", 1_000_000, "2026-03-01");
    await addTx(hhA, "expense", 250_050, "2026-03-15");
    await addTx(hhA, "savings", 100_000, "2026-03-20");
    await addTx(hhA, "investment", 50_000, "2026-04-02");
    await addTx(hhA, "expense", 900_000, "2026-05-05");
    await addTx(hhA, "income", 400_000, "2025-12-10");
    await addTx(hhB, "income", 777_700, "2026-03-03");
    await addTx(hhB, "expense", 11_100, "2026-04-04");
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

  it("aggregates integer agorot per month with zero-filled buckets and a negative month", async () => {
    const o = await buildReportOverview(hhA, period("quarter", "2026-05"), TODAY);
    expect(o.period.range).toEqual({ startISO: "2026-03-01", endISO: "2026-05-31" });
    expect(o.totals).toMatchObject({
      income: 1_000_000,
      expense: 1_150_050,
      savings: 100_000,
      investment: 50_000,
      outgoing: 1_300_050,
      balance: -300_050,
      transactionCount: 5,
    });
    expect(o.buckets.map((b) => [b.monthKey, b.balance, b.transactionCount])).toEqual([
      ["2026-03", 649_950, 3],
      ["2026-04", -50_000, 1],
      ["2026-05", -900_000, 1],
    ]);
    expect(o.comparison?.range).toEqual({ startISO: "2025-12-01", endISO: "2026-02-28" });
    expect(o.comparison?.totals.income).toBe(400_000);
    expect(o.comparison?.metrics.expense.state).toBe("new-activity");
  });

  it("isolates workspaces", async () => {
    const a = await buildReportOverview(hhA, period("custom", "2026-06", "2026-03-01", "2026-04-30"), TODAY);
    const b = await buildReportOverview(hhB, period("custom", "2026-06", "2026-03-01", "2026-04-30"), TODAY);
    expect(a.totals.income).toBe(1_000_000);
    expect(b.totals).toMatchObject({ income: 777_700, expense: 11_100, transactionCount: 2 });
  });

  it("respects inclusive custom boundaries inside partial months", async () => {
    const o = await buildReportOverview(hhA, period("custom", "2026-06", "2026-03-15", "2026-04-02"), TODAY);
    expect(o.totals).toMatchObject({ expense: 250_050, savings: 100_000, investment: 50_000, income: 0 });
    expect(o.buckets.map((b) => b.status)).toEqual(["partial", "partial"]);
  });

  it("includes due recurring transactions after the report sync and excludes pending manual occurrences", async () => {
    await createRecurring(
      hhB,
      recurringInput(hhB, { startDateISO: "2026-06-01", registrationMode: "manual", description: "cp51 ידנית" }),
      "2026-04-01",
    );
    await createRecurring(hhB, recurringInput(hhB, { startDateISO: "2026-04-10", description: "cp51 אוטומטית" }), "2026-04-01");
    const range = period("custom", "2026-06", "2026-04-01", "2026-06-30");

    const before = await buildReportOverview(hhB, range, TODAY);
    expect(before.totals.expense).toBe(11_100);

    expect(await syncRecurringForReport(hhB, TODAY)).toBe("ok");

    const after = await buildReportOverview(hhB, range, TODAY);
    expect(after.totals.expense).toBe(11_100 + 3 * 12_345);

    const pending = await RecurringOccurrenceModel.countDocuments({ householdId: oid(hhB), status: "pending" });
    expect(pending).toBe(1);
    const fromManual = await TransactionModel.countDocuments({
      householdId: oid(hhB),
      description: "cp51 ידנית",
    });
    expect(fromManual).toBe(0);

    expect(await syncRecurringForReport(hhB, TODAY)).toBe("ok");
    const again = await buildReportOverview(hhB, range, TODAY);
    expect(again.totals.expense).toBe(after.totals.expense);
  });

  it("reports empty and future-only ranges without fabricated data", async () => {
    const empty = await buildReportOverview(hhA, period("month", "2026-01"), TODAY);
    expect(empty.totals.transactionCount).toBe(0);
    expect(empty.buckets).toHaveLength(1);
    expect(empty.buckets[0]).toMatchObject({ income: 0, balance: 0, status: "complete" });

    const future = await buildReportOverview(hhA, period("month", "2026-09"), TODAY);
    expect(future.plan.isFutureOnly).toBe(true);
    expect(future.comparison).toBeNull();
    expect(future.averages.values).toBeNull();
    expect(future.allocation).toEqual([]);
  });

  it("aligns an incomplete current period with the same elapsed portion of the previous one", async () => {
    const o = await buildReportOverview(hhA, period("half", "2026-06"), TODAY);
    expect(o.plan.isIncomplete).toBe(true);
    expect(o.plan.currentCompared).toEqual({ startISO: "2026-01-01", endISO: "2026-06-20" });
    expect(o.comparison?.range).toEqual({ startISO: "2025-07-01", endISO: "2025-12-20" });
    expect(o.comparison?.totals.income).toBe(400_000);
    expect(o.buckets.at(-1)?.status).toBe("current");
    expect(o.averages.elapsedMonths).toBe(6);
    expect(o.averages.includesPartialMonth).toBe(true);
  });
});