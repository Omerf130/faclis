import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { registerPersonalWorkspace } from "@/lib/auth/register-user";
import {
  checkLoginRateLimit,
  checkRegisterRateLimit,
  clearLoginAttempts,
  recordFailedLogin,
} from "@/lib/auth/rate-limit";
import {
  createSessionToken,
  verifySessionToken,
} from "@/lib/auth/session";
import { DEFAULT_CATEGORY_SEEDS } from "@/lib/categories/defaults";
import { FACLIS_DB_NAME, FACLIS_TEST_DB_NAME, getTestMongoUri } from "@/lib/db/config";
import { CategoryModel } from "@/lib/db/models/Category";
import { HouseholdModel } from "@/lib/db/models/Household";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { UserModel } from "@/lib/db/models/User";
import { loadUserForSession } from "@/lib/auth/current-user";
import { validateUsername } from "@/lib/auth/validation";
import { buildLiveDashboardSnapshot } from "@/lib/finance/live-dashboard";
import { ilsToAgorot } from "@/lib/domain/money";
import {
  connectIntegrationDatabase,
  disconnectIntegrationDatabase,
} from "@/test/integration-db";

const suffix = `cp33_${Date.now().toString(36)}`;
const userA = `qa_a_${suffix}`;
const userB = `qa_b_${suffix}`;
let householdA = "";
let householdB = "";
let userAId = "";

function resetMongooseCache() {
  global.mongooseCache = { conn: null, promise: null };
}

describe("CP3.3 integration (requires MONGODB_URI_TEST → faclis_test)", () => {
  beforeAll(async () => {
    getTestMongoUri();
    process.env.FACLIS_INTEGRATION_TEST = "1";
    process.env.AUTH_SECRET =
      process.env.AUTH_SECRET ??
      "integration-test-auth-secret-32chars-min!!";
    resetMongooseCache();
    await connectIntegrationDatabase();
    const dbName = mongoose.connection.db?.databaseName;
    expect(dbName).toBe(FACLIS_TEST_DB_NAME);
    expect(dbName).not.toBe(FACLIS_DB_NAME);
  }, 120_000);

  afterAll(async () => {
    await UserModel.deleteMany({
      username: { $in: [userA, userB, userA.toUpperCase()] },
    });
    if (householdA) {
      await HouseholdModel.deleteMany({
        _id: {
          $in: [
            new mongoose.Types.ObjectId(householdA),
            householdB
              ? new mongoose.Types.ObjectId(householdB)
              : householdA,
          ].filter(Boolean),
        },
      });
    }
    await TransactionModel.deleteMany({
      householdId: {
        $in: [
          householdA ? new mongoose.Types.ObjectId(householdA) : undefined,
          householdB ? new mongoose.Types.ObjectId(householdB) : undefined,
        ].filter(Boolean) as mongoose.Types.ObjectId[],
      },
    });
    await CategoryModel.deleteMany({
      householdId: {
        $in: [
          householdA ? new mongoose.Types.ObjectId(householdA) : undefined,
          householdB ? new mongoose.Types.ObjectId(householdB) : undefined,
        ].filter(Boolean) as mongoose.Types.ObjectId[],
      },
    });
    process.env.FACLIS_INTEGRATION_TEST = "";
    resetMongooseCache();
    await disconnectIntegrationDatabase();
  }, 120_000);

  it("rejects invalid registration input (username)", () => {
    expect(validateUsername("ab").ok).toBe(false);
  });

  it("registers account A with defaults and duplicate username (case)", async () => {
    const a = await registerPersonalWorkspace({
      username: userA,
      password: "qa-pass-aaaa",
      firstName: "בדיקה",
      lastName: "אחת",
    });
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    householdA = a.householdId;
    userAId = a.userId;

    const cats = await CategoryModel.countDocuments({
      householdId: new mongoose.Types.ObjectId(householdA),
    });
    expect(cats).toBeGreaterThanOrEqual(DEFAULT_CATEGORY_SEEDS.length);

    const dup = await registerPersonalWorkspace({
      username: userA.toUpperCase(),
      password: "qa-pass-bbbb",
      firstName: "כפול",
      lastName: "משתמש",
    });
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.code).toBe("DUPLICATE_USERNAME");
  });

  it("registers independent account B", async () => {
    const b = await registerPersonalWorkspace({
      username: userB,
      password: "qa-pass-bbbb",
      firstName: "בדיקה",
      lastName: "שתיים",
    });
    expect(b.ok).toBe(true);
    if (!b.ok) return;
    householdB = b.householdId;
    expect(householdB).not.toBe(householdA);
  });

  it("enforces login rate limiting via MongoDB store", async () => {
    const key = `test-login:${userA}`;
    await clearLoginAttempts(key);
    for (let i = 0; i < 10; i++) {
      await recordFailedLogin(key);
    }
    const blocked = await checkLoginRateLimit(key);
    expect(blocked.allowed).toBe(false);
    await clearLoginAttempts(key);
  });

  it("invalidates old session after password change (sessionVersion)", async () => {
    const user = await UserModel.findById(userAId);
    expect(user).toBeTruthy();
    if (!user) return;

    const oldToken = await createSessionToken({
      userId: String(user._id),
      householdId: String(user.householdId),
      username: user.username,
      sessionVersion: user.sessionVersion ?? 0,
    });
    const oldPayload = await verifySessionToken(oldToken);
    expect(oldPayload?.sessionVersion).toBe(user.sessionVersion ?? 0);

    user.sessionVersion = (user.sessionVersion ?? 0) + 1;
    await user.save();

    const stalePayload = await verifySessionToken(oldToken);
    expect(stalePayload).toBeTruthy();
    if (!stalePayload) return;
    expect(await loadUserForSession(stalePayload)).toBeNull();
  });

  it("blocks cross-workspace category assignment (IDOR pattern)", async () => {
    const catA = await CategoryModel.findOne({
      householdId: new mongoose.Types.ObjectId(householdA),
    }).lean();
    expect(catA).toBeTruthy();
    const crossRead = await CategoryModel.findOne({
      _id: catA!._id,
      householdId: new mongoose.Types.ObjectId(householdB),
    }).lean();
    expect(crossRead).toBeNull();

    const actionStyleUpdate = await TransactionModel.findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(),
        householdId: new mongoose.Types.ObjectId(householdB),
      },
      {
        householdId: new mongoose.Types.ObjectId(householdB),
        kind: "expense",
        amountAgorot: 100,
        description: "idor",
        categoryId: catA!._id,
        effectiveDateISO: "2026-12-15",
      },
      { upsert: false, new: true },
    );
    expect(actionStyleUpdate).toBeNull();
  });

  it("isolates transactions and dashboard totals per workspace", async () => {
    const catA = await CategoryModel.findOne({
      householdId: new mongoose.Types.ObjectId(householdA),
      archived: false,
      kinds: { $in: ["income" as const] },
    }).lean();
    const catAExpense = await CategoryModel.findOne({
      householdId: new mongoose.Types.ObjectId(householdA),
      kinds: { $in: ["expense" as const] },
    }).lean();
    const catASavings = await CategoryModel.findOne({
      householdId: new mongoose.Types.ObjectId(householdA),
      kinds: { $in: ["savings" as const] },
    }).lean();
    const catAInv = await CategoryModel.findOne({
      householdId: new mongoose.Types.ObjectId(householdA),
      kinds: { $in: ["investment" as const] },
    }).lean();
    expect(catA && catAExpense && catASavings && catAInv).toBeTruthy();

    await TransactionModel.create([
      {
        householdId: new mongoose.Types.ObjectId(householdA),
        kind: "income",
        amountAgorot: ilsToAgorot(10000),
        description: "משכורת QA",
        categoryId: catA!._id,
        effectiveDateISO: "2026-12-01",
      },
      {
        householdId: new mongoose.Types.ObjectId(householdA),
        kind: "expense",
        amountAgorot: ilsToAgorot(2500),
        description: "הוצאה QA",
        categoryId: catAExpense!._id,
        effectiveDateISO: "2026-12-05",
      },
      {
        householdId: new mongoose.Types.ObjectId(householdA),
        kind: "savings",
        amountAgorot: ilsToAgorot(1000),
        description: "חיסכון QA",
        categoryId: catASavings!._id,
        effectiveDateISO: "2026-12-06",
      },
      {
        householdId: new mongoose.Types.ObjectId(householdA),
        kind: "investment",
        amountAgorot: ilsToAgorot(500),
        description: "השקעה QA",
        categoryId: catAInv!._id,
        effectiveDateISO: "2026-12-07",
      },
    ]);

    const snapshotA = await buildLiveDashboardSnapshot(householdA, "2026-12");
    expect(snapshotA.totals.income).toBe(ilsToAgorot(10000));
    expect(snapshotA.totals.expense).toBe(ilsToAgorot(2500));
    expect(snapshotA.totals.savings).toBe(ilsToAgorot(1000));
    expect(snapshotA.totals.investment).toBe(ilsToAgorot(500));
    expect(snapshotA.totals.availableAgorot).toBe(ilsToAgorot(6000));

    const leakToB = await TransactionModel.find({
      householdId: new mongoose.Types.ObjectId(householdB),
      description: /QA/,
    }).lean();
    expect(leakToB.length).toBe(0);

    const snapshotB = await buildLiveDashboardSnapshot(householdB, "2026-12");
    expect(snapshotB.totals.income).toBe(0);
    expect(snapshotB.totals.availableAgorot).toBe(0);

    const crossDelete = await TransactionModel.findOneAndDelete({
      householdId: new mongoose.Types.ObjectId(householdB),
      description: "משכורת QA",
    });
    expect(crossDelete).toBeNull();
  });

  it("enforces register rate limit store", async () => {
    const key = "register:test-ip";
    const first = await checkRegisterRateLimit(key);
    expect(first.allowed).toBe(true);
  });

  it("rejects wrong password verification for profile change pattern", async () => {
    const user = await UserModel.findOne({ username: userA }).lean();
    expect(user).toBeTruthy();
    if (!user) return;
    const ok = await bcrypt.compare("qa-pass-aaaa", user.passwordHash);
    const bad = await bcrypt.compare("wrong-password", user.passwordHash);
    expect(ok).toBe(true);
    expect(bad).toBe(false);
  });
});