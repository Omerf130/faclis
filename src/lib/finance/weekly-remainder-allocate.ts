import mongoose from "mongoose";
import { connectDatabase } from "@/lib/db/connect";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { CategoryModel } from "@/lib/db/models/Category";
import { WeeklyBudgetNotificationDismissalModel } from "@/lib/db/models/WeeklyBudgetNotificationDismissal";
import { WeeklyBudgetRemainderIdempotencyModel } from "@/lib/db/models/WeeklyBudgetRemainderIdempotency";
import type { Agorot } from "@/lib/domain/money";
import { isValidWeekSundayISO } from "@/lib/dates/israel-week";
import {
  loadAssignedForWeek,
  resolveWeeklyBudget,
} from "@/lib/finance/weekly-budget-service";
import { computeWeeklyBudgetMetrics } from "@/lib/finance/weekly-budget-core";
import {
  isTransientTransactionError,
  touchWeeklyBudgetWeekLock,
} from "@/lib/finance/weekly-week-lock";

export type RemainderAllocateInput = {
  householdId: string;
  weekSundayISO: string;
  kind: "savings" | "investment";
  amountAgorot: number;
  description: string;
  categoryId: string;
  effectiveDateISO: string;
  idempotencyKey?: string;
};

export type RemainderAllocateResult =
  | { ok: true; transactionId: string; idempotentReplay?: boolean }
  | {
      ok: false;
      code:
        | "WEEK_NOT_CONFIGURED"
        | "NO_REMAINDER"
        | "AMOUNT_EXCEEDS_REMAINDER"
        | "BAD_CATEGORY"
        | "INVALID_WEEK"
        | "FAILED";
    };

const MAX_TX_RETRIES = 4;

async function claimIdempotency(
  householdId: string,
  idempotencyKey: string,
  weekSundayISO: string,
): Promise<
  | { kind: "proceed" }
  | { kind: "replay"; transactionId: string }
> {
  await connectDatabase();
  const existing = await WeeklyBudgetRemainderIdempotencyModel.findOne({
    householdId: new mongoose.Types.ObjectId(householdId),
    idempotencyKey,
  }).lean();
  if (existing?.transactionId) {
    return {
      kind: "replay",
      transactionId: String(existing.transactionId),
    };
  }

  try {
    await WeeklyBudgetRemainderIdempotencyModel.create({
      householdId: new mongoose.Types.ObjectId(householdId),
      idempotencyKey,
      weekSundayISO,
      status: "pending",
    });
    return { kind: "proceed" };
  } catch (e) {
    if (
      e &&
      typeof e === "object" &&
      "code" in e &&
      (e as { code?: number }).code === 11000
    ) {
      const dup = await WeeklyBudgetRemainderIdempotencyModel.findOne({
        householdId: new mongoose.Types.ObjectId(householdId),
        idempotencyKey,
      }).lean();
      if (dup?.transactionId) {
        return {
          kind: "replay",
          transactionId: String(dup.transactionId),
        };
      }
    }
    throw e;
  }
}

async function finalizeIdempotency(
  householdId: string,
  idempotencyKey: string,
  transactionId: mongoose.Types.ObjectId,
): Promise<void> {
  await WeeklyBudgetRemainderIdempotencyModel.updateOne(
    {
      householdId: new mongoose.Types.ObjectId(householdId),
      idempotencyKey,
    },
    { $set: { transactionId, status: "completed" } },
  );
}

async function releaseIdempotencyClaim(
  householdId: string,
  idempotencyKey: string,
): Promise<void> {
  await WeeklyBudgetRemainderIdempotencyModel.deleteOne({
    householdId: new mongoose.Types.ObjectId(householdId),
    idempotencyKey,
    transactionId: { $exists: false },
  });
}

/**
 * Atomically validates weekly remainder and inserts an assigned savings/investment.
 * Uses a per-week mutex document + MongoDB transaction (with retries on write conflict).
 */
export async function allocateWeeklyRemainderBalance(
  input: RemainderAllocateInput,
): Promise<RemainderAllocateResult> {
  const {
    householdId,
    weekSundayISO,
    kind,
    amountAgorot,
    description,
    categoryId,
    effectiveDateISO,
    idempotencyKey,
  } = input;

  if (!isValidWeekSundayISO(weekSundayISO)) {
    return { ok: false, code: "INVALID_WEEK" };
  }
  if (amountAgorot < 1 || !Number.isInteger(amountAgorot)) {
    return { ok: false, code: "AMOUNT_EXCEEDS_REMAINDER" };
  }

  if (idempotencyKey?.trim()) {
    const claim = await claimIdempotency(
      householdId,
      idempotencyKey.trim(),
      weekSundayISO,
    );
    if (claim.kind === "replay") {
      return {
        ok: true,
        transactionId: claim.transactionId,
        idempotentReplay: true,
      };
    }
  }

  await connectDatabase();
  let lastError: unknown;

  for (let attempt = 0; attempt < MAX_TX_RETRIES; attempt++) {
    const session = await mongoose.startSession();
    try {
      let createdId: mongoose.Types.ObjectId | null = null;
      await session.withTransaction(async () => {
        await touchWeeklyBudgetWeekLock(householdId, weekSundayISO, session);

        const resolved = await resolveWeeklyBudget(householdId, weekSundayISO);
        if (!resolved.configured) {
          throw new Error("WEEK_NOT_CONFIGURED");
        }
        const assigned = await loadAssignedForWeek(
          householdId,
          weekSundayISO,
          session,
        );
        const metrics = computeWeeklyBudgetMetrics(resolved, assigned);
        if (metrics.remainingAgorot <= 0) {
          throw new Error("NO_REMAINDER");
        }
        if (amountAgorot > metrics.remainingAgorot) {
          throw new Error("AMOUNT_EXCEEDS_REMAINDER");
        }

        const cat = await CategoryModel.findOne({
          _id: new mongoose.Types.ObjectId(categoryId),
          householdId: new mongoose.Types.ObjectId(householdId),
          kinds: kind,
          archived: false,
        }).session(session);
        if (!cat) throw new Error("BAD_CATEGORY");

        const [doc] = await TransactionModel.create(
          [
            {
              householdId: new mongoose.Types.ObjectId(householdId),
              kind,
              amountAgorot: amountAgorot as Agorot,
              description,
              categoryId: cat._id,
              effectiveDateISO,
              weeklyBudgetId: weekSundayISO,
            },
          ],
          { session },
        );
        createdId = doc._id as mongoose.Types.ObjectId;

        const afterAssigned = await loadAssignedForWeek(
          householdId,
          weekSundayISO,
          session,
        );
        const afterMetrics = computeWeeklyBudgetMetrics(resolved, afterAssigned);
        if (afterMetrics.remainingAgorot <= 0) {
          await WeeklyBudgetNotificationDismissalModel.findOneAndUpdate(
            {
              householdId: new mongoose.Types.ObjectId(householdId),
              sourceWeekSundayISO: weekSundayISO,
            },
            {
              householdId: new mongoose.Types.ObjectId(householdId),
              sourceWeekSundayISO: weekSundayISO,
            },
            { upsert: true, session },
          );
        }
      });

      if (!createdId) {
        return { ok: false, code: "FAILED" };
      }

      if (idempotencyKey?.trim()) {
        await finalizeIdempotency(
          householdId,
          idempotencyKey.trim(),
          createdId,
        );
      }

      return { ok: true, transactionId: String(createdId) };
    } catch (e) {
      lastError = e;
      const msg = e instanceof Error ? e.message : "";
      if (msg === "WEEK_NOT_CONFIGURED") {
        if (idempotencyKey?.trim()) {
          await releaseIdempotencyClaim(householdId, idempotencyKey.trim());
        }
        return { ok: false, code: "WEEK_NOT_CONFIGURED" };
      }
      if (msg === "NO_REMAINDER") {
        if (idempotencyKey?.trim()) {
          await releaseIdempotencyClaim(householdId, idempotencyKey.trim());
        }
        return { ok: false, code: "NO_REMAINDER" };
      }
      if (msg === "AMOUNT_EXCEEDS_REMAINDER") {
        if (idempotencyKey?.trim()) {
          await releaseIdempotencyClaim(householdId, idempotencyKey.trim());
        }
        return { ok: false, code: "AMOUNT_EXCEEDS_REMAINDER" };
      }
      if (msg === "BAD_CATEGORY") {
        if (idempotencyKey?.trim()) {
          await releaseIdempotencyClaim(householdId, idempotencyKey.trim());
        }
        return { ok: false, code: "BAD_CATEGORY" };
      }
      if (isTransientTransactionError(e) && attempt < MAX_TX_RETRIES - 1) {
        continue;
      }
      if (idempotencyKey?.trim()) {
        await releaseIdempotencyClaim(householdId, idempotencyKey.trim());
      }
      throw e;
    } finally {
      await session.endSession();
    }
  }

  if (idempotencyKey?.trim()) {
    await releaseIdempotencyClaim(householdId, idempotencyKey.trim());
  }
  throw lastError;
}