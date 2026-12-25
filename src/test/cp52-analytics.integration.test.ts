import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { getTestMongoUri, FACLIS_TEST_DB_NAME } from "@/lib/db/config";
import { CategoryModel } from "@/lib/db/models/Category";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { connectIntegrationDatabase, disconnectIntegrationDatabase } from "@/test/integration-db";
import { buildReportData, buildReportOverview } from "@/lib/reports/report-service";
import { resolveReportPeriod, type ReportTab } from "@/lib/reports/report-period";

const oid = () => new mongoose.Types.ObjectId();
const householdId = oid();
const other = oid();
const archived = oid();
const active = oid();
const today = "2026-03-15";
const resolution = resolveReportPeriod({ monthKey: "2026-03", period: "month", from: null, to: null });
if (!resolution.ok) throw new Error();
const period = resolution.period;
const report = (tab: ReportTab) => buildReportData(String(householdId), period, today, tab);

describe("active report detail aggregation (faclis_test only)", () => {
  beforeAll(async () => {
    getTestMongoUri();
    process.env.FACLIS_INTEGRATION_TEST = "1";
    await connectIntegrationDatabase();
    expect(mongoose.connection.db?.databaseName).toBe(FACLIS_TEST_DB_NAME);
    const meta = { householdId, kinds: ["income", "expense", "savings", "investment"], iconKey: "home", color: "#abcdef" };
    await CategoryModel.insertMany([
      { ...meta, _id: archived, nameHe: "ישנה", archived: true },
      { ...meta, _id: active, nameHe: "פעילה" },
    ]);
    const base = { householdId, categoryId: archived, effectiveDateISO: today, description: "cp52" };
    await TransactionModel.insertMany([
      { ...base, kind: "expense", amountAgorot: 10001, recurringOccurrenceId: oid() },
      { ...base, kind: "expense", amountAgorot: 9999, effectiveDateISO: "2026-03-01" },
      { ...base, kind: "expense", amountAgorot: 5000, effectiveDateISO: "2026-02-15" },
      { ...base, kind: "expense", amountAgorot: 8888, effectiveDateISO: "2026-02-16" },
      { ...base, kind: "expense", amountAgorot: 7777, effectiveDateISO: "2026-03-16" },
      { ...base, kind: "income", amountAgorot: 12345 },
      { ...base, kind: "income", amountAgorot: 37035, categoryId: active },
      { ...base, kind: "income", amountAgorot: 99999, householdId: other },
      { ...base, kind: "savings", amountAgorot: 20000, recurringOccurrenceId: oid() },
      { ...base, kind: "investment", amountAgorot: 40000 },
    ]);
  });
  afterAll(async () => {
    if (mongoose.connection.db?.databaseName !== FACLIS_TEST_DB_NAME) return;
    await TransactionModel.deleteMany({ householdId: { $in: [householdId, other] } });
    await CategoryModel.deleteMany({ householdId });
    await disconnectIntegrationDatabase();
  });

  it("ranks income in one workspace, retains archived metadata, and preserves overview totals", async () => {
    const { overview, details } = await report("income");
    expect(overview).toEqual(await buildReportOverview(String(householdId), period, today));
    expect(details).toMatchObject({
      tab: "income", categories: [
        { nameHe: "פעילה", share: 75, comparison: { current: 37035, percent: null } },
        { nameHe: "ישנה", share: 25, archived: true, count: 1, iconKey: "home" },
      ],
    });
  });

  it("uses occurrence links only on expenses and aligned date cutoffs for both sides", async () => {
    const { details } = await report("expenses");
    expect(details).toMatchObject({
      tab: "expenses", sources: { recurring: 10001, other: 9999 },
      categories: [{ count: 2, comparison: { current: 20000, previous: 5000, difference: 15000, percent: 300 } }],
    });
  });

  it("keeps the same category separate across savings and investment kinds", async () => {
    expect((await report("savings")).details).toMatchObject({
      tab: "savings",
      savings: [{ share: 100, comparison: { current: 20000 } }],
      investment: [{ share: 100, comparison: { current: 40000 } }],
    });
  });

  it("returns just the insights for overview, no detailed report for a future period", async () => {
    const { details } = await report("overview");
    expect(details).toEqual({ tab: "overview", insights: expect.any(Array) });
    expect((await buildReportData(String(householdId), period, "2026-02-28", "income")).details).toBeNull();
  });
});
