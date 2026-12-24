import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const MonthlyBudgetSummaryDismissalSchema = new Schema(
  {
    householdId: {
      type: Schema.Types.ObjectId,
      ref: "Household",
      required: true,
    },
    sourceMonthKey: {
      type: String,
      required: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/,
    },
  },
  { timestamps: true },
);

MonthlyBudgetSummaryDismissalSchema.index(
  { householdId: 1, sourceMonthKey: 1 },
  { unique: true },
);

export type MonthlyBudgetSummaryDismissalDocument = InferSchemaType<
  typeof MonthlyBudgetSummaryDismissalSchema
> & { _id: mongoose.Types.ObjectId };

export const MonthlyBudgetSummaryDismissalModel: Model<MonthlyBudgetSummaryDismissalDocument> =
  mongoose.models.MonthlyBudgetSummaryDismissal ??
  mongoose.model<MonthlyBudgetSummaryDismissalDocument>(
    "MonthlyBudgetSummaryDismissal",
    MonthlyBudgetSummaryDismissalSchema,
  );