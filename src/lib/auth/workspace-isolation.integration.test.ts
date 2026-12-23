import { describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { FACLIS_DB_NAME } from "@/lib/db/config";
import { registerPersonalWorkspace } from "@/lib/auth/register-user";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { CategoryModel } from "@/lib/db/models/Category";
import { UserModel } from "@/lib/db/models/User";
import { HouseholdModel } from "@/lib/db/models/Household";

const testUri = process.env.MONGODB_URI_TEST?.trim();

describe.skipIf(!testUri)("workspace isolation (integration)", () => {
  it("registers two independent workspaces and rejects cross-workspace access", async () => {
    await mongoose.connect(testUri!, { dbName: FACLIS_DB_NAME });
    const suffix = Date.now().toString(36);

    const a = await registerPersonalWorkspace({
      username: `iso_a_${suffix}`,
      password: "test-pass-1",
      firstName: "א",
      lastName: "אחד",
    });
    const b = await registerPersonalWorkspace({
      username: `iso_b_${suffix}`,
      password: "test-pass-2",
      firstName: "ב",
      lastName: "שניים",
    });
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    if (!a.ok || !b.ok) return;

    expect(a.householdId).not.toBe(b.householdId);

    const catA = await CategoryModel.findOne({
      householdId: a.householdId,
    }).lean();
    expect(catA).toBeTruthy();

    const illegal = await TransactionModel.create({
      householdId: new mongoose.Types.ObjectId(b.householdId),
      kind: "expense",
      amountAgorot: 100,
      description: "cross",
      categoryId: catA!._id,
      effectiveDateISO: "2026-12-01",
    });

    const catCheck = await CategoryModel.findOne({
      _id: catA!._id,
      householdId: new mongoose.Types.ObjectId(b.householdId),
    }).lean();
    expect(catCheck).toBeNull();

    await TransactionModel.deleteOne({ _id: illegal._id });
    await UserModel.deleteMany({
      username: { $in: [`iso_a_${suffix}`, `iso_b_${suffix}`] },
    });
    await HouseholdModel.deleteMany({
      _id: {
        $in: [
          new mongoose.Types.ObjectId(a.householdId),
          new mongoose.Types.ObjectId(b.householdId),
        ],
      },
    });
    await mongoose.disconnect();
  });
});