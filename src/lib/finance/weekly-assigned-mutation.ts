import mongoose from "mongoose";
import { connectDatabase } from "@/lib/db/connect";
import { isValidWeekSundayISO } from "@/lib/dates/israel-week";
import { touchWeeklyBudgetWeekLock } from "@/lib/finance/weekly-week-lock";

export function collectWeekSundayIds(
  ...values: (string | null | undefined)[]
): string[] {
  return [
    ...new Set(
      values.filter(
        (w): w is string => Boolean(w && isValidWeekSundayISO(w)),
      ),
    ),
  ].sort();
}

export type WeeklyMutationSession = {
  session?: mongoose.ClientSession;
};

/**
 * Serializes mutations that affect assigned weekly consumption for the given weeks.
 */
export async function runWeeklyAssignedMutation(
  householdId: string,
  weekSundayISOs: (string | null | undefined)[],
  run: (ctx: WeeklyMutationSession) => Promise<void>,
): Promise<void> {
  const weeks = collectWeekSundayIds(...weekSundayISOs);
  await connectDatabase();

  if (weeks.length === 0) {
    await run({});
    return;
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      for (const week of weeks) {
        await touchWeeklyBudgetWeekLock(householdId, week, session);
      }
      await run({ session });
    });
  } finally {
    await session.endSession();
  }
}