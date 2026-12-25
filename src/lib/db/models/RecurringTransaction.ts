import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import type {
  RecurringFrequency,
  RecurringRegistrationMode,
  RecurringStatus,
} from "@/lib/finance/recurring-core";

const KINDS = ["income", "expense", "savings", "investment"] as const;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const RecurringTransactionSchema = new Schema(
  {
    householdId: {
      type: Schema.Types.ObjectId,
      ref: "Household",
      required: true,
    },
    kind: { type: String, enum: KINDS, required: true },
    description: { type: String, required: true, trim: true, maxlength: 200 },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    amountAgorot: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "סכום חייב להיות שלם באגורות",
      },
    },
    frequency: {
      type: String,
      enum: ["weekly", "monthly", "bimonthly", "yearly"],
      required: true,
    },
    weekday: { type: Number, min: 0, max: 6 },
    dayOfMonth: { type: Number, min: 1, max: 31 },
    startDateISO: { type: String, required: true, match: ISO_DATE },
    registrationMode: {
      type: String,
      enum: ["automatic", "manual"],
      required: true,
    },
    weeklyBudgetEnabled: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ["active", "paused", "cancelled"],
      default: "active",
    },
    /** Processing cursor: the next scheduled date not yet materialized. */
    nextOccurrenceDateISO: { type: String, required: true, match: ISO_DATE },
    lastGeneratedDateISO: { type: String, match: ISO_DATE },
    pausedAt: { type: Date },
    cancelledAt: { type: Date },
    revision: { type: Number, default: 0 },
  },
  { timestamps: true },
);

RecurringTransactionSchema.index({
  householdId: 1,
  status: 1,
  nextOccurrenceDateISO: 1,
});

export type RecurringTransactionDocument = InferSchemaType<
  typeof RecurringTransactionSchema
> & {
  _id: mongoose.Types.ObjectId;
  kind: TransactionKind;
  frequency: RecurringFrequency;
  registrationMode: RecurringRegistrationMode;
  status: RecurringStatus;
};

export const RecurringTransactionModel: Model<RecurringTransactionDocument> =
  mongoose.models.RecurringTransaction ??
  mongoose.model<RecurringTransactionDocument>(
    "RecurringTransaction",
    RecurringTransactionSchema,
  );