import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/** Dismissal of positive previous-week remainder notification (no financial effect). */
const WeeklyBudgetNotificationDismissalSchema = new Schema(
  {
    householdId: {
      type: Schema.Types.ObjectId,
      ref: "Household",
      required: true,
      index: true,
    },
    /** The completed week (Sunday) that had the positive remainder. */
    sourceWeekSundayISO: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
  },
  { timestamps: true },
);

WeeklyBudgetNotificationDismissalSchema.index(
  { householdId: 1, sourceWeekSundayISO: 1 },
  { unique: true },
);

export type WeeklyBudgetNotificationDismissalDocument = InferSchemaType<
  typeof WeeklyBudgetNotificationDismissalSchema
> & { _id: mongoose.Types.ObjectId };

export const WeeklyBudgetNotificationDismissalModel: Model<WeeklyBudgetNotificationDismissalDocument> =
  mongoose.models.WeeklyBudgetNotificationDismissal ??
  mongoose.model<WeeklyBudgetNotificationDismissalDocument>(
    "WeeklyBudgetNotificationDismissal",
    WeeklyBudgetNotificationDismissalSchema,
  );