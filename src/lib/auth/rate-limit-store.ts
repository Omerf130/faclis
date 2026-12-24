import { connectDatabase } from "@/lib/db/connect";
import { RateLimitBucketModel } from "@/lib/db/models/RateLimitBucket";

export async function checkPersistedRateLimit(
  scope: string,
  bucketKey: string,
  maxAttempts: number,
  _windowMs: number,
): Promise<{ allowed: boolean; retryAfterMs?: number }> {
  await connectDatabase();
  const now = Date.now();
  const doc = await RateLimitBucketModel.findOne({ scope, bucketKey }).lean();

  if (!doc || doc.resetAt.getTime() <= now) {
    return { allowed: true };
  }
  if (doc.count >= maxAttempts) {
    return { allowed: false, retryAfterMs: doc.resetAt.getTime() - now };
  }
  return { allowed: true };
}

export async function recordPersistedRateAttempt(
  scope: string,
  bucketKey: string,
  windowMs: number,
): Promise<void> {
  await connectDatabase();
  const now = new Date();
  const existing = await RateLimitBucketModel.findOne({ scope, bucketKey });
  if (!existing || existing.resetAt <= now) {
    await RateLimitBucketModel.findOneAndUpdate(
      { scope, bucketKey },
      {
        scope,
        bucketKey,
        count: 1,
        resetAt: new Date(Date.now() + windowMs),
      },
      { upsert: true },
    );
    return;
  }
  existing.count += 1;
  await existing.save();
}

export async function clearPersistedRateLimit(
  scope: string,
  bucketKey: string,
): Promise<void> {
  await connectDatabase();
  await RateLimitBucketModel.deleteOne({ scope, bucketKey });
}