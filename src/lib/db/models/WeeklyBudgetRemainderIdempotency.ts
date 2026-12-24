import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const WeeklyBudgetRemainderIdempotencySchema = new Schema(
  {
    householdId: {
      type: Schema.Types.ObjectId,
      ref: "Household",
      required: true,
      index: true,
    },
    idempotencyKey: { type: String, required: true, trim: true },
    weekSundayISO: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    transactionId: { type: Schema.Types.ObjectId, ref: "Transaction" },
    status: {
      type: String,
      enum: ["pending", "completed"],
      required: true,
    },
  },
  { timestamps: true },
);

WeeklyBudgetRemainderIdempotencySchema.index(
  { householdId: 1, idempotencyKey: 1 },
  { unique: true },
);

export type WeeklyBudgetRemainderIdempotencyDocument = InferSchemaType<
  typeof WeeklyBudgetRemainderIdempotencySchema
> & { _id: mongoose.Types.ObjectId };

export const WeeklyBudgetRemainderIdempotencyModel: Model<WeeklyBudgetRemainderIdempotencyDocument> =
  mongoose.models.WeeklyBudgetRemainderIdempotency ??
  mongoose.model<WeeklyBudgetRemainderIdempotencyDocument>(
    "WeeklyBudgetRemainderIdempotency",
    WeeklyBudgetRemainderIdempotencySchema,
  );