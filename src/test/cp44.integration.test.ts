import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { registerPersonalWorkspace } from "@/lib/auth/register-user";
import { loadUserForSession } from "@/lib/auth/current-user";
import {
  createSessionToken,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/auth/session";
import { FACLIS_DB_NAME, FACLIS_TEST_DB_NAME, getTestMongoUri } from "@/lib/db/config";
import { CategoryModel } from "@/lib/db/models/Category";
import { HouseholdModel } from "@/lib/db/models/Household";
import { UserModel } from "@/lib/db/models/User";
import { updateUserThemePreference } from "@/lib/user/theme-service";
import {
  connectIntegrationDatabase,
  disconnectIntegrationDatabase,
} from "@/test/integration-db";

const suffix = `cp44_${Date.now().toString(36)}`;
const usernameA = `qa_cp44a_${suffix}`;
const usernameB = `qa_cp44b_${suffix}`;
let sessionA: SessionPayload;
let sessionB: SessionPayload;

function resetMongooseCache() {
  global.mongooseCache = { conn: null, promise: null };
}

async function storedTheme(userId: string) {
  const raw = await UserModel.collection.findOne(
    { _id: new mongoose.Types.ObjectId(userId) },
    { projection: { themePreference: 1 } },
  );
  return raw?.themePreference;
}

describe("CP4.4 theme preference (MONGODB_URI_TEST → faclis_test)", () => {
  beforeAll(async () => {
    getTestMongoUri();
    process.env.FACLIS_INTEGRATION_TEST = "1";
    process.env.AUTH_SECRET =
      process.env.AUTH_SECRET ?? "integration-test-auth-secret-32chars-min!!";
    resetMongooseCache();
    await connectIntegrationDatabase();
    expect(mongoose.connection.db?.databaseName).toBe(FACLIS_TEST_DB_NAME);
    expect(mongoose.connection.db?.databaseName).not.toBe(FACLIS_DB_NAME);

    const sessions: SessionPayload[] = [];
    for (const username of [usernameA, usernameB]) {
      const reg = await registerPersonalWorkspace({
        username,
        password: "TestPass123!",
        firstName: "ערכת",
        lastName: "נושא",
      });
      if (!reg.ok) throw new Error("register failed");
      sessions.push({
        userId: reg.userId,
        householdId: reg.householdId,
        username: reg.username,
        sessionVersion: reg.sessionVersion,
      });
    }
    [sessionA, sessionB] = sessions;
  });

  afterAll(async () => {
    const users = await UserModel.find({ username: { $in: [usernameA, usernameB] } }).lean();
    await UserModel.deleteMany({ username: { $in: [usernameA, usernameB] } });
    for (const u of users) {
      await HouseholdModel.deleteMany({ _id: u.householdId });
      await CategoryModel.deleteMany({ householdId: u.householdId });
    }
    await disconnectIntegrationDatabase();
  });

  it("newly registered users default to dark", async () => {
    expect(await storedTheme(sessionA.userId)).toBe("dark");
    const profile = await loadUserForSession(sessionA);
    expect(profile?.themePreference).toBe("dark");
  });

  it("existing users without a stored preference resolve to dark (no migration)", async () => {
    await UserModel.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(sessionB.userId) },
      { $unset: { themePreference: "" } },
    );
    expect(await storedTheme(sessionB.userId)).toBeUndefined();
    const profile = await loadUserForSession(sessionB);
    expect(profile?.themePreference).toBe("dark");
  });

  it("persists a valid preference and updates only that field", async () => {
    const before = await UserModel.collection.findOne({
      _id: new mongoose.Types.ObjectId(sessionA.userId),
    });
    const res = await updateUserThemePreference(sessionA, "light");
    expect(res).toEqual({ ok: true, theme: "light" });
    const after = await UserModel.collection.findOne({
      _id: new mongoose.Types.ObjectId(sessionA.userId),
    });
    expect(after?.themePreference).toBe("light");
    const strip = (doc: Record<string, unknown> | null) => {
      const copy = { ...doc };
      delete copy.themePreference;
      delete copy.updatedAt;
      return copy;
    };
    expect(strip(after)).toEqual(strip(before));
  });

  it("rejects invalid preferences without writing", async () => {
    for (const bad of ["blue", "", "system", "LIGHT", null, { $ne: "dark" }]) {
      const res = await updateUserThemePreference(sessionA, bad);
      expect(res.ok).toBe(false);
    }
    expect(await storedTheme(sessionA.userId)).toBe("light");
    await expect(
      UserModel.updateOne(
        { _id: new mongoose.Types.ObjectId(sessionA.userId) },
        { $set: { themePreference: "blue" } },
        { runValidators: true },
      ),
    ).rejects.toThrow();
  });

  it("enforces session identity and isolates users", async () => {
    const foreignHousehold = await updateUserThemePreference(
      { ...sessionA, householdId: sessionB.householdId },
      "dark",
    );
    expect(foreignHousehold.ok).toBe(false);

    const staleVersion = await updateUserThemePreference(
      { ...sessionA, sessionVersion: sessionA.sessionVersion + 1 },
      "dark",
    );
    expect(staleVersion.ok).toBe(false);

    const badId = await updateUserThemePreference(
      { ...sessionA, userId: "not-an-id" },
      "dark",
    );
    expect(badId.ok).toBe(false);

    expect(await storedTheme(sessionA.userId)).toBe("light");

    await updateUserThemePreference(sessionB, "dark");
    expect(await storedTheme(sessionA.userId)).toBe("light");
    expect((await loadUserForSession(sessionB))?.themePreference).toBe("dark");
    expect((await loadUserForSession(sessionA))?.themePreference).toBe("light");
  });

  it("loads the saved preference in a new session (cross-device)", async () => {
    const token = await createSessionToken(sessionA);
    const fresh = await verifySessionToken(token);
    expect(fresh).not.toBeNull();
    const profile = await loadUserForSession(fresh!);
    expect(profile?.themePreference).toBe("light");
  });

  it("rapid consecutive updates end on the last requested value", async () => {
    const sequence = ["dark", "light", "dark", "light", "dark"] as const;
    for (const t of sequence) {
      const res = await updateUserThemePreference(sessionA, t);
      expect(res.ok).toBe(true);
    }
    expect(await storedTheme(sessionA.userId)).toBe("dark");

    await Promise.all(
      ["light", "light", "light"].map((t) => updateUserThemePreference(sessionA, t)),
    );
    expect(await storedTheme(sessionA.userId)).toBe("light");
  });
});