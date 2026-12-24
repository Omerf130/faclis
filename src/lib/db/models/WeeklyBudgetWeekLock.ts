import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/** Per-household/week mutex document — writers touch this in a transaction to serialize conflicting weekly budget mutations. */
const WeeklyBudgetWeekLockSchema = new Schema(
  {
    householdId: {
      type: Schema.Types.ObjectId,
      ref: "Household",
      required: true,
    },
    weekSundayISO: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    revision: { type: Number, required: true, default: 0 },
  },
  { timestamps: true },
);

WeeklyBudgetWeekLockSchema.index(
  { householdId: 1, weekSundayISO: 1 },
  { unique: true },
);

export type WeeklyBudgetWeekLockDocument = InferSchemaType<
  typeof WeeklyBudgetWeekLockSchema
> & { _id: mongoose.Types.ObjectId };

export const WeeklyBudgetWeekLockModel: Model<WeeklyBudgetWeekLockDocument> =
  mongoose.models.WeeklyBudgetWeekLock ??
  mongoose.model<WeeklyBudgetWeekLockDocument>(
    "WeeklyBudgetWeekLock",
    WeeklyBudgetWeekLockSchema,
  );