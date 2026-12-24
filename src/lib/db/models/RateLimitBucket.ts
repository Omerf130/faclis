import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const RateLimitBucketSchema = new Schema(
  {
    scope: { type: String, required: true, trim: true, maxlength: 32 },
    bucketKey: { type: String, required: true, trim: true, maxlength: 256 },
    count: { type: Number, required: true, min: 0, default: 0 },
    resetAt: { type: Date, required: true },
  },
  { timestamps: false },
);

RateLimitBucketSchema.index(
  { scope: 1, bucketKey: 1 },
  { unique: true },
);
RateLimitBucketSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });

export type RateLimitBucketDocument = InferSchemaType<
  typeof RateLimitBucketSchema
> & { _id: mongoose.Types.ObjectId };

export const RateLimitBucketModel: Model<RateLimitBucketDocument> =
  mongoose.models.RateLimitBucket ??
  mongoose.model<RateLimitBucketDocument>(
    "RateLimitBucket",
    RateLimitBucketSchema,
  );