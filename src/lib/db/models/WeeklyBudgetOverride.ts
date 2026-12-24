import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const WeeklyBudgetOverrideSchema = new Schema(
  {
    householdId: {
      type: Schema.Types.ObjectId,
      ref: "Household",
      required: true,
      index: true,
    },
    weekSundayISO: {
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

WeeklyBudgetOverrideSchema.index(
  { householdId: 1, weekSundayISO: 1 },
  { unique: true },
);

export type WeeklyBudgetOverrideDocument = InferSchemaType<
  typeof WeeklyBudgetOverrideSchema
> & { _id: mongoose.Types.ObjectId };

export const WeeklyBudgetOverrideModel: Model<WeeklyBudgetOverrideDocument> =
  mongoose.models.WeeklyBudgetOverride ??
  mongoose.model<WeeklyBudgetOverrideDocument>(
    "WeeklyBudgetOverride",
    WeeklyBudgetOverrideSchema,
  );