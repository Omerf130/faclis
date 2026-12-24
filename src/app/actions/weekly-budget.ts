"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { connectDatabase } from "@/lib/db/connect";
import { WeeklyBudgetDefaultModel } from "@/lib/db/models/WeeklyBudgetDefault";
import { WeeklyBudgetOverrideModel } from "@/lib/db/models/WeeklyBudgetOverride";
import { WeeklyBudgetNotificationDismissalModel } from "@/lib/db/models/WeeklyBudgetNotificationDismissal";
import { requireCurrentUser } from "@/lib/auth/current-user";
import { parseIlsInputToAgorot } from "@/lib/money/parse-ils";
import {
  assertEffectiveDateNotFuture,
  isValidEffectiveDateISO,
} from "@/lib/dates/effective-date";
import {
  israelCalendarDateISO,
  isValidWeekSundayISO,
  weekSundayContaining,
} from "@/lib/dates/israel-week";
import {
  buildWeeklyBudgetSnapshot,
} from "@/lib/finance/weekly-budget-service";
import type { WeeklyBudgetSnapshot } from "@/lib/finance/weekly-budget-service";
import { effectiveDateToMonthKey } from "@/lib/finance/month-key";
import { allocateWeeklyRemainderBalance } from "@/lib/finance/weekly-remainder-allocate";
import { touchWeeklyBudgetWeekLock } from "@/lib/finance/weekly-week-lock";

export type WeeklyBudgetActionResult =
  | { ok: true }
  | { ok: false; errorHe: string };

const ALLOCATE_ERRORS: Record<string, string> = {
  WEEK_NOT_CONFIGURED: "לשבוע זה אין תקציב מוגדר",
  NO_REMAINDER: "אין יתרה חיובית לשיוך ביתר",
  AMOUNT_EXCEEDS_REMAINDER: "הסכום חורג מהיתרה הנותרת",
  BAD_CATEGORY: "קטגוריה לא תקינה",
  INVALID_WEEK: "שבוע לא תקין",
  FAILED: "הפעולה נכשלה",
};

function revalidateWeekly() {
  revalidatePath("/");
  revalidatePath("/budgets");
}

export async function getWeeklyBudgetSnapshot(
  weekSundayISO: string,
): Promise<WeeklyBudgetSnapshot> {
  const user = await requireCurrentUser();
  return buildWeeklyBudgetSnapshot(user.householdId, weekSundayISO);
}

export async function setDefaultWeeklyBudgetAction(
  formData: FormData,
): Promise<WeeklyBudgetActionResult> {
  const user = await requireCurrentUser();
  const parsed = parseIlsInputToAgorot(String(formData.get("amount") ?? ""));
  if (!parsed.ok) return { ok: false, errorHe: parsed.errorHe };

  const effectiveFrom =
    String(formData.get("effectiveFromWeekSunday") ?? "").trim() ||
    weekSundayContaining(israelCalendarDateISO());
  if (!isValidWeekSundayISO(effectiveFrom)) {
    return { ok: false, errorHe: "תאריך תחילת תקציב לא תקין" };
  }

  await connectDatabase();
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await touchWeeklyBudgetWeekLock(
        user.householdId,
        effectiveFrom,
        session,
      );
      await WeeklyBudgetDefaultModel.create(
        [
          {
            householdId: new mongoose.Types.ObjectId(user.householdId),
            effectiveFromWeekSunday: effectiveFrom,
            budgetAgorot: parsed.agorot,
          },
        ],
        { session },
      );
    });
  } finally {
    await session.endSession();
  }

  revalidateWeekly();
  return { ok: true };
}

export async function setWeekOverrideBudgetAction(
  formData: FormData,
): Promise<WeeklyBudgetActionResult> {
  const user = await requireCurrentUser();
  const week = String(formData.get("weekSundayISO") ?? "").trim();
  if (!isValidWeekSundayISO(week)) {
    return { ok: false, errorHe: "שבוע לא תקין" };
  }
  const parsed = parseIlsInputToAgorot(String(formData.get("amount") ?? ""));
  if (!parsed.ok) return { ok: false, errorHe: parsed.errorHe };

  await connectDatabase();
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await touchWeeklyBudgetWeekLock(user.householdId, week, session);
      await WeeklyBudgetOverrideModel.findOneAndUpdate(
        {
          householdId: new mongoose.Types.ObjectId(user.householdId),
          weekSundayISO: week,
        },
        {
          householdId: new mongoose.Types.ObjectId(user.householdId),
          weekSundayISO: week,
          budgetAgorot: parsed.agorot,
        },
        { upsert: true, session },
      );
    });
  } finally {
    await session.endSession();
  }

  revalidateWeekly();
  return { ok: true };
}

export async function resetWeekOverrideAction(
  weekSundayISO: string,
): Promise<WeeklyBudgetActionResult> {
  const user = await requireCurrentUser();
  if (!isValidWeekSundayISO(weekSundayISO)) {
    return { ok: false, errorHe: "שבוע לא תקין" };
  }
  await connectDatabase();
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await touchWeeklyBudgetWeekLock(user.householdId, weekSundayISO, session);
      await WeeklyBudgetOverrideModel.deleteOne(
        {
          householdId: new mongoose.Types.ObjectId(user.householdId),
          weekSundayISO,
        },
        { session },
      );
    });
  } finally {
    await session.endSession();
  }
  revalidateWeekly();
  return { ok: true };
}

export async function dismissPreviousWeekNotificationAction(
  sourceWeekSundayISO: string,
): Promise<WeeklyBudgetActionResult> {
  const user = await requireCurrentUser();
  if (!isValidWeekSundayISO(sourceWeekSundayISO)) {
    return { ok: false, errorHe: "שבוע לא תקין" };
  }
  await connectDatabase();
  await WeeklyBudgetNotificationDismissalModel.findOneAndUpdate(
    {
      householdId: new mongoose.Types.ObjectId(user.householdId),
      sourceWeekSundayISO,
    },
    {
      householdId: new mongoose.Types.ObjectId(user.householdId),
      sourceWeekSundayISO,
    },
    { upsert: true },
  );
  revalidateWeekly();
  return { ok: true };
}

export async function allocateRemainingToTransactionAction(
  formData: FormData,
): Promise<WeeklyBudgetActionResult> {
  const user = await requireCurrentUser();
  const weekSundayISO = String(formData.get("weekSundayISO") ?? "").trim();
  const kind = formData.get("kind");
  if (kind !== "savings" && kind !== "investment") {
    return { ok: false, errorHe: "סוג תנועה לא תקין" };
  }

  const amount = parseIlsInputToAgorot(String(formData.get("amount") ?? ""));
  if (!amount.ok) return { ok: false, errorHe: amount.errorHe };

  const description = String(formData.get("description") ?? "").trim();
  if (description.length < 1) return { ok: false, errorHe: "יש להזין תיאור" };

  const categoryId = String(formData.get("categoryId") ?? "").trim();
  const effectiveDateISO = String(formData.get("effectiveDateISO") ?? "").trim();
  if (!isValidEffectiveDateISO(effectiveDateISO)) {
    return { ok: false, errorHe: "תאריך לא תקין" };
  }
  const future = assertEffectiveDateNotFuture(effectiveDateISO);
  if (!future.ok) return { ok: false, errorHe: future.errorHe };

  const idempotencyKey = String(formData.get("idempotencyKey") ?? "").trim();

  const result = await allocateWeeklyRemainderBalance({
    householdId: user.householdId,
    weekSundayISO,
    kind,
    amountAgorot: amount.agorot,
    description,
    categoryId,
    effectiveDateISO,
    idempotencyKey: idempotencyKey || undefined,
  });

  if (!result.ok) {
    return {
      ok: false,
      errorHe: ALLOCATE_ERRORS[result.code] ?? "הפעולה נכשלה",
    };
  }

  revalidateWeekly();
  revalidatePath(`/transactions`);
  revalidatePath(
    `/transactions?month=${effectiveDateToMonthKey(effectiveDateISO)}`,
  );
  return { ok: true };
}