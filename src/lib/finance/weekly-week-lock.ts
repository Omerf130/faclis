import mongoose from "mongoose";
import { connectDatabase } from "@/lib/db/connect";
import { WeeklyBudgetWeekLockModel } from "@/lib/db/models/WeeklyBudgetWeekLock";
import { isValidWeekSundayISO } from "@/lib/dates/israel-week";

/**
 * Touch the per-week mutex document inside a MongoDB transaction.
 * Concurrent writers for the same household/week contend on this document;
 * MongoDB transactions then serialize commits so remainder reads see a consistent assigned sum.
 */
export async function touchWeeklyBudgetWeekLock(
  householdId: string,
  weekSundayISO: string,
  session: mongoose.ClientSession,
): Promise<void> {
  if (!isValidWeekSundayISO(weekSundayISO)) {
    throw new Error("INVALID_WEEK");
  }
  await connectDatabase();
  await WeeklyBudgetWeekLockModel.findOneAndUpdate(
    {
      householdId: new mongoose.Types.ObjectId(householdId),
      weekSundayISO,
    },
    {
      $setOnInsert: {
        householdId: new mongoose.Types.ObjectId(householdId),
        weekSundayISO,
      },
      $inc: { revision: 1 },
    },
    { upsert: true, session, new: true },
  );
}

export function isTransientTransactionError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const label = (error as { errorLabels?: string[] }).errorLabels;
  if (label?.includes("TransientTransactionError")) return true;
  const code = (error as { code?: number }).code;
  return code === 112; // WriteConflict
}