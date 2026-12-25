import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import type { TransactionKind } from "@/lib/domain/transaction-types";

const KINDS = ["income", "expense", "savings", "investment"] as const;

const TransactionSchema = new Schema(
  {
    householdId: {
      type: Schema.Types.ObjectId,
      ref: "Household",
      required: true,
      index: true,
    },
    kind: { type: String, enum: KINDS, required: true },
    amountAgorot: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "סכום חייב להיות שלם באגורות",
      },
    },
    description: { type: String, required: true, trim: true, maxlength: 200 },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    effectiveDateISO: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    notes: { type: String, trim: true, maxlength: 500 },
    weeklyBudgetId: { type: String, trim: true, maxlength: 64 },
    /** Set when registered from a recurring occurrence (at most one per occurrence). */
    recurringOccurrenceId: {
      type: Schema.Types.ObjectId,
      ref: "RecurringOccurrence",
    },
  },
  { timestamps: true },
);

TransactionSchema.index(
  { recurringOccurrenceId: 1 },
  {
    unique: true,
    partialFilterExpression: { recurringOccurrenceId: { $type: "objectId" } },
  },
);

TransactionSchema.index({ householdId: 1, effectiveDateISO: -1 });
TransactionSchema.index({ householdId: 1, kind: 1, effectiveDateISO: -1 });
TransactionSchema.index({ householdId: 1, categoryId: 1 });
TransactionSchema.index({ householdId: 1, weeklyBudgetId: 1 });

export type TransactionDocument = InferSchemaType<typeof TransactionSchema> & {
  _id: mongoose.Types.ObjectId;
  kind: TransactionKind;
};

export const TransactionModel: Model<TransactionDocument> =
  mongoose.models.Transaction ??
  mongoose.model<TransactionDocument>("Transaction", TransactionSchema);