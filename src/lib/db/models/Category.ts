import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import type { TransactionKind } from "@/lib/domain/transaction-types";

const KINDS = ["income", "expense", "savings", "investment"] as const;

const CategorySchema = new Schema(
  {
    householdId: {
      type: Schema.Types.ObjectId,
      ref: "Household",
      required: true,
      index: true,
    },
    nameHe: { type: String, required: true, trim: true, maxlength: 80 },
    iconKey: { type: String, required: true, trim: true, maxlength: 32 },
    color: { type: String, required: true, trim: true, maxlength: 16 },
    kinds: {
      type: [String],
      enum: KINDS,
      required: true,
      validate: {
        validator: (v: string[]) => v.length > 0,
        message: "נדרש לפחות סוג תנועה אחד",
      },
    },
    archived: { type: Boolean, default: false, index: true },
    /** Idempotent default seed key (unique per household when set). */
    seedKey: { type: String, trim: true, maxlength: 64, sparse: true },
  },
  { timestamps: true },
);

CategorySchema.index(
  { householdId: 1, seedKey: 1 },
  { unique: true, partialFilterExpression: { seedKey: { $type: "string" } } },
);

export type CategoryDocument = InferSchemaType<typeof CategorySchema> & {
  _id: mongoose.Types.ObjectId;
  kinds: TransactionKind[];
};

export const CategoryModel: Model<CategoryDocument> =
  mongoose.models.Category ??
  mongoose.model<CategoryDocument>("Category", CategorySchema);