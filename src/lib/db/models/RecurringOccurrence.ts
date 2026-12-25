import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import type { RecurringOccurrenceStatus } from "@/lib/finance/recurring-core";

const KINDS = ["income", "expense", "savings", "investment"] as const;

const RecurringOccurrenceSchema = new Schema(
  {
    householdId: {
      type: Schema.Types.ObjectId,
      ref: "Household",
      required: true,
    },
    recurringId: {
      type: Schema.Types.ObjectId,
      ref: "RecurringTransaction",
      required: true,
    },
    scheduledDateISO: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    kind: { type: String, enum: KINDS, required: true },
    description: { type: String, required: true, trim: true, maxlength: 200 },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    /** Expected amount while pending; the registered amount once approved. */
    amountAgorot: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "סכום חייב להיות שלם באגורות",
      },
    },
    status: {
      type: String,
      enum: ["pending", "registered", "skipped"],
      required: true,
    },
    /** Why an automatic occurrence was held for review instead of registered. */
    issue: { type: String, enum: ["category_unavailable"] },
    weeklyBudgetId: { type: String, trim: true, maxlength: 64 },
    transactionId: { type: Schema.Types.ObjectId, ref: "Transaction" },
    resolvedAt: { type: Date },
  },
  { timestamps: true },
);

RecurringOccurrenceSchema.index(
  { householdId: 1, recurringId: 1, scheduledDateISO: 1 },
  { unique: true },
);
RecurringOccurrenceSchema.index({ householdId: 1, status: 1, scheduledDateISO: 1 });
RecurringOccurrenceSchema.index({ householdId: 1, scheduledDateISO: 1 });

export type RecurringOccurrenceDocument = InferSchemaType<
  typeof RecurringOccurrenceSchema
> & {
  _id: mongoose.Types.ObjectId;
  kind: TransactionKind;
  status: RecurringOccurrenceStatus;
};

export const RecurringOccurrenceModel: Model<RecurringOccurrenceDocument> =
  mongoose.models.RecurringOccurrence ??
  mongoose.model<RecurringOccurrenceDocument>(
    "RecurringOccurrence",
    RecurringOccurrenceSchema,
  );