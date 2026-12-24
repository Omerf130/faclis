import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const MonthlyCategoryPlanDefaultSchema = new Schema(
  {
    householdId: {
      type: Schema.Types.ObjectId,
      ref: "Household",
      required: true,
      index: true,
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
      index: true,
    },
    /** First month (YYYY-MM inclusive) this row applies. */
    effectiveFromMonthKey: {
      type: String,
      required: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/,
    },
    amountAgorot: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "סכום חייב להיות שלם באגורות",
      },
    },
    /** When false, no active plan from this month forward until a later row changes it. */
    enabled: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);

MonthlyCategoryPlanDefaultSchema.index(
  { householdId: 1, categoryId: 1, effectiveFromMonthKey: -1 },
);

export type MonthlyCategoryPlanDefaultDocument = InferSchemaType<
  typeof MonthlyCategoryPlanDefaultSchema
> & { _id: mongoose.Types.ObjectId };

export const MonthlyCategoryPlanDefaultModel: Model<MonthlyCategoryPlanDefaultDocument> =
  mongoose.models.MonthlyCategoryPlanDefault ??
  mongoose.model<MonthlyCategoryPlanDefaultDocument>(
    "MonthlyCategoryPlanDefault",
    MonthlyCategoryPlanDefaultSchema,
  );