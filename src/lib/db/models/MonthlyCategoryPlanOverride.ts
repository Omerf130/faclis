import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const MonthlyCategoryPlanOverrideSchema = new Schema(
  {
    householdId: {
      type: Schema.Types.ObjectId,
      ref: "Household",
      required: true,
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    monthKey: {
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
    enabled: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);

MonthlyCategoryPlanOverrideSchema.index(
  { householdId: 1, categoryId: 1, monthKey: 1 },
  { unique: true },
);

export type MonthlyCategoryPlanOverrideDocument = InferSchemaType<
  typeof MonthlyCategoryPlanOverrideSchema
> & { _id: mongoose.Types.ObjectId };

export const MonthlyCategoryPlanOverrideModel: Model<MonthlyCategoryPlanOverrideDocument> =
  mongoose.models.MonthlyCategoryPlanOverride ??
  mongoose.model<MonthlyCategoryPlanOverrideDocument>(
    "MonthlyCategoryPlanOverride",
    MonthlyCategoryPlanOverrideSchema,
  );