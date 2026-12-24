import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const WeeklyBudgetDefaultSchema = new Schema(
  {
    householdId: {
      type: Schema.Types.ObjectId,
      ref: "Household",
      required: true,
      index: true,
    },
    /** First week (Sunday ISO) this default applies — inclusive. */
    effectiveFromWeekSunday: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    budgetAgorot: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "תקציב חייב להיות שלם באגורות",
      },
    },
  },
  { timestamps: true },
);

WeeklyBudgetDefaultSchema.index(
  { householdId: 1, effectiveFromWeekSunday: -1 },
);

export type WeeklyBudgetDefaultDocument = InferSchemaType<
  typeof WeeklyBudgetDefaultSchema
> & { _id: mongoose.Types.ObjectId };

export const WeeklyBudgetDefaultModel: Model<WeeklyBudgetDefaultDocument> =
  mongoose.models.WeeklyBudgetDefault ??
  mongoose.model<WeeklyBudgetDefaultDocument>(
    "WeeklyBudgetDefault",
    WeeklyBudgetDefaultSchema,
  );