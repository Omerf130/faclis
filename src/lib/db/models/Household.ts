import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const HouseholdSchema = new Schema(
  {
    displayName: { type: String, required: true, trim: true, maxlength: 120 },
  },
  { timestamps: true },
);

export type HouseholdDocument = InferSchemaType<typeof HouseholdSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const HouseholdModel: Model<HouseholdDocument> =
  mongoose.models.Household ??
  mongoose.model<HouseholdDocument>("Household", HouseholdSchema);