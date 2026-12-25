import mongoose from "mongoose";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/reports/transactions/route";
import { getOptionalCurrentUser } from "@/lib/auth/current-user";
import { FACLIS_DB_NAME, FACLIS_TEST_DB_NAME, getTestMongoUri } from "@/lib/db/config";
import { CategoryModel } from "@/lib/db/models/Category";
import { HouseholdModel } from "@/lib/db/models/Household";
import { RecurringOccurrenceModel } from "@/lib/db/models/RecurringOccurrence";
import { RecurringTransactionModel } from "@/lib/db/models/RecurringTransaction";
import { TransactionModel } from "@/lib/db/models/Transaction";
import {
  getReportTransactions,
  REPORT_TRANSACTIONS_PAGE_SIZE,
} from "@/lib/reports/report-transactions";
import { connectIntegrationDatabase, disconnectIntegrationDatabase } from "@/test/integration-db";

vi.mock("@/lib/auth/current-user", () => ({ getOptionalCurrentUser: vi.fn() }));

const oid = () => new mongoose.Types.ObjectId();
const a = oid();
const b = oid();
const archived = oid();
const active = oid();
const foreign = oid();
const today = "2024-06-20";
const query = { categoryId: String(archived), kind: "expense", from: "2024-06-10", to: today };
const originalFlag = process.env.FACLIS_INTEGRATION_TEST;

function transaction(effectiveDateISO: string, amountAgorot: number) {
  return {
    householdId: a,
    categoryId: archived,
    kind: "expense" as const,
    effectiveDateISO,
    amountAgorot,
    description: `תנועה ${amountAgorot}`,
    notes: "not part of the report",
  };
}

async function page(overrides: Record<string, string> = {}) {
  const result = await getReportTransactions(String(a), { ...query, ...overrides }, today);
  if (!result.ok) throw new Error(`Unexpected status ${result.status}`);
  return result.page;
}

describe("CP5.2 category drill-down (MONGODB_URI_TEST → faclis_test)", () => {
  beforeAll(async () => {
    getTestMongoUri();
    process.env.FACLIS_INTEGRATION_TEST = "1";
    global.mongooseCache = { conn: null, promise: null };
    await connectIntegrationDatabase();
    expect(mongoose.connection.db?.databaseName).toBe(FACLIS_TEST_DB_NAME);
    expect(mongoose.connection.db?.databaseName).not.toBe(FACLIS_DB_NAME);

    await HouseholdModel.create([{ _id: a, displayName: "CP52 A" }, { _id: b, displayName: "CP52 B" }]);
    const category = { nameHe: "בדיקה", iconKey: "circle", color: "#abcdef" };
    await CategoryModel.create([
      { ...category, _id: archived, householdId: a, archived: true, kinds: ["expense", "income"] },
      { ...category, _id: active, householdId: a, kinds: ["expense"] },
      { ...category, _id: foreign, householdId: b, kinds: ["expense"] },
    ]);
    await TransactionModel.insertMany([
      transaction("2024-06-09", 1),
      transaction(query.from, 101),
      { ...transaction(today, 202), recurringOccurrenceId: oid() },
      transaction("2024-06-21", 2),
      { ...transaction(today, 500), kind: "income" },
      { ...transaction(today, 600), householdId: b, categoryId: foreign },
      // Even an inconsistent cross-household reference must not enter A's totals.
      { ...transaction(today, 700), householdId: b },
      ...Array.from({ length: REPORT_TRANSACTIONS_PAGE_SIZE + 1 }, () => ({
        ...transaction(today, 10), categoryId: active,
      })),
      { ...transaction(query.from, 20), categoryId: active },
    ]);
    const recurring = {
      householdId: a, categoryId: active, description: "קבועה", amountAgorot: 900, kind: "expense" as const,
    };
    await RecurringOccurrenceModel.create({
      ...recurring, recurringId: oid(), scheduledDateISO: today, status: "pending",
    });
    await RecurringTransactionModel.create({
      ...recurring, frequency: "monthly", dayOfMonth: 20, registrationMode: "automatic",
      startDateISO: today, nextOccurrenceDateISO: today,
    });
  });

  afterAll(async () => {
    try {
      if (mongoose.connection.db?.databaseName !== FACLIS_TEST_DB_NAME) return;
      const scope = { householdId: { $in: [a, b] } };
      await TransactionModel.deleteMany(scope);
      await RecurringOccurrenceModel.deleteMany(scope);
      await RecurringTransactionModel.deleteMany(scope);
      await CategoryModel.deleteMany(scope);
      await HouseholdModel.deleteMany({ _id: scope.householdId });
    } finally {
      await disconnectIntegrationDatabase();
      if (originalFlag === undefined) delete process.env.FACLIS_INTEGRATION_TEST;
      else process.env.FACLIS_INTEGRATION_TEST = originalFlag;
    }
  });

  it("includes both endpoints, archived categories and registered occurrences only", async () => {
    const result = await page();
    expect(result).toMatchObject({ categoryNameHe: "בדיקה", count: 2, totalAgorot: 303, nextCursor: null });
    expect(result.rows).toEqual([202, 101].map((amountAgorot, index) => ({
      id: expect.any(String),
      description: `תנועה ${amountAgorot}`,
      effectiveDateISO: index === 0 ? today : query.from,
      amountAgorot,
      kind: "expense",
    })));
    expect(await page({ to: query.from })).toMatchObject({ count: 1, totalAgorot: 101 });
    expect(await page({ kind: "income" })).toMatchObject({ count: 1, totalAgorot: 500 });
  });

  it("clamps to Israel today, including empty and future-only windows", async () => {
    expect(await page({ to: "2024-07-01" })).toMatchObject({ count: 2, totalAgorot: 303 });
    for (const date of ["2024-06-11", "2024-06-21"]) {
      expect(await page({ from: date, to: date })).toMatchObject({
        count: 0, totalAgorot: 0, rows: [], nextCursor: null,
      });
    }
  });

  it("pages tied dates deterministically, preserving totals without materializing recurring items", async () => {
    const categoryId = String(active);
    const first = await page({ categoryId });
    const size = REPORT_TRANSACTIONS_PAGE_SIZE;
    expect(first.rows).toHaveLength(size);
    expect(first.nextCursor).toBeTruthy();
    const second = await page({ categoryId, cursor: first.nextCursor! });
    for (const result of [first, second]) {
      expect(result).toMatchObject({ count: size + 2, totalAgorot: (size + 1) * 10 + 20 });
    }
    expect(second.nextCursor).toBeNull();
    expect(second.rows.map((row) => row.effectiveDateISO)).toEqual([today, query.from]);
    const ids = [...first.rows, ...second.rows].map((row) => row.id);
    expect(new Set(ids).size).toBe(size + 2);
    expect(ids.slice(0, -1)).toEqual(ids.slice(0, -1).sort().reverse());
    expect(await RecurringTransactionModel.findOne({ householdId: a }).lean())
      .toMatchObject({ nextOccurrenceDateISO: today });
    expect(await RecurringOccurrenceModel.countDocuments({ householdId: a })).toBe(1);
  });

  it("requires a current user and derives household only from that user", async () => {
    const url = `https://example.test/api/reports/transactions?month=2024-06&${new URLSearchParams(query)}`;
    const current = vi.mocked(getOptionalCurrentUser);
    current.mockResolvedValueOnce(null);
    expect((await GET(new Request(url))).status).toBe(401);
    current.mockResolvedValue({
      id: String(oid()), username: "cp52", firstName: "", lastName: "", householdId: String(a),
      sessionVersion: 0, themePreference: "dark",
    });
    expect((await GET(new Request(`${url}&householdId=${b}`))).status).toBe(400);
    expect((await GET(new Request(`${url}&kind=income`))).status).toBe(400);
    expect((await GET(new Request(url.replace(String(archived), String(foreign))))).status).toBe(404);
    const response = await GET(new Request(url));
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toMatchObject({ count: 2, totalAgorot: 303 });
  });

  it("rejects malformed filters, oversized ranges before clamping, and invalid cursors", async () => {
    for (const invalid of [
      { categoryId: "123" }, { kind: "balance" }, { kind: { $ne: "income" } },
      { from: "2024-02-30" }, { from: "2024-06-21" }, { to: "2029-06-10" },
      { cursor: "bad" }, { cursor: `2024-06-09:${oid()}` }, { cursor: `2024-06-21:${oid()}` },
    ]) {
      expect(await getReportTransactions(String(a), { ...query, ...invalid }, today))
        .toEqual({ ok: false, status: 400 });
    }
    expect(await page({ to: "2029-06-09" })).toMatchObject({ count: 2 });
    expect(await getReportTransactions(String(a), { ...query, kind: "investment" }, today))
      .toEqual({ ok: false, status: 404 });
  });
});
