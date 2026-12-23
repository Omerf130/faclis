import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDatabase } from "@/lib/db/connect";
import { HouseholdModel } from "@/lib/db/models/Household";
import { UserModel } from "@/lib/db/models/User";
import { ensureDefaultCategories } from "@/lib/categories/ensure-defaults";

export type RegisterUserInput = {
  username: string;
  password: string;
  firstName: string;
  lastName: string;
};

export type RegisterUserResult =
  | {
      ok: true;
      userId: string;
      householdId: string;
      username: string;
      sessionVersion: number;
    }
  | { ok: false; errorHe: string; code?: "DUPLICATE_USERNAME" };

export async function registerPersonalWorkspace(
  input: RegisterUserInput,
): Promise<RegisterUserResult> {
  await connectDatabase();

  const passwordHash = await bcrypt.hash(input.password, 12);
  const workspaceLabel = `${input.firstName} ${input.lastName}`.trim();

  const session = await mongoose.startSession();
  try {
    let createdUser:
      | {
          userId: string;
          householdId: string;
          username: string;
          sessionVersion: number;
        }
      | undefined;

    await session.withTransaction(async () => {
      const household = await HouseholdModel.create(
        [{ displayName: workspaceLabel || input.username }],
        { session },
      );
      const householdId = household[0]._id;

      try {
        const users = await UserModel.create(
          [
            {
              householdId,
              username: input.username,
              passwordHash,
              firstName: input.firstName,
              lastName: input.lastName,
              sessionVersion: 0,
            },
          ],
          { session },
        );
        const user = users[0];
        await ensureDefaultCategories(String(householdId), { session });
        createdUser = {
          userId: String(user._id),
          householdId: String(householdId),
          username: user.username,
          sessionVersion: 0,
        };
      } catch (err) {
        if (
          err &&
          typeof err === "object" &&
          "code" in err &&
          (err as { code: number }).code === 11000
        ) {
          throw Object.assign(new Error("DUPLICATE_USERNAME"), {
            code: "DUPLICATE_USERNAME",
          });
        }
        throw err;
      }
    });

    if (!createdUser) {
      return { ok: false, errorHe: "ההרשמה נכשלה. נסו שוב." };
    }
    return { ok: true, ...createdUser };
  } catch (err) {
    const duplicate =
      err instanceof Error && err.message === "DUPLICATE_USERNAME";
    if (duplicate) {
      return {
        ok: false,
        code: "DUPLICATE_USERNAME",
        errorHe: "שם המשתמש כבר תפוס",
      };
    }
    throw err;
  } finally {
    await session.endSession();
  }
}