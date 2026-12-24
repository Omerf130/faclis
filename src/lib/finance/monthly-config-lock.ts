import mongoose from "mongoose";
import { connectDatabase } from "@/lib/db/connect";
import { parseReportingMonthKey } from "@/lib/dates/reporting-month";

const lockSchema = new mongoose.Schema(
  {
    householdId: { type: mongoose.Schema.Types.ObjectId, required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, required: true },
    revision: { type: Number, default: 0 },
  },
  { collection: "monthlycategoryconfiglocks" },
);

const MonthlyCategoryConfigLockModel =
  mongoose.models.MonthlyCategoryConfigLock ??
  mongoose.model(
    "MonthlyCategoryConfigLock",
    lockSchema,
  );

export function isValidMonthKey(key: string): boolean {
  return parseReportingMonthKey(key) !== null;
}

export async function touchMonthlyCategoryConfigLock(
  householdId: string,
  categoryId: string,
  session?: mongoose.ClientSession,
): Promise<void> {
  await connectDatabase();
  await MonthlyCategoryConfigLockModel.findOneAndUpdate(
    {
      householdId: new mongoose.Types.ObjectId(householdId),
      categoryId: new mongoose.Types.ObjectId(categoryId),
    },
    {
      $setOnInsert: {
        householdId: new mongoose.Types.ObjectId(householdId),
        categoryId: new mongoose.Types.ObjectId(categoryId),
      },
      $inc: { revision: 1 },
    },
    { upsert: true, session, new: true },
  );
}