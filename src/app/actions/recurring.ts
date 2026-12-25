"use server";

import { revalidatePath } from "next/cache";
import mongoose from "mongoose";
import { requireServerSession } from "@/lib/auth/session";
import { ensureDefaultCategories } from "@/lib/categories/ensure-defaults";
import { connectDatabase } from "@/lib/db/connect";
import { israelCalendarDateISO } from "@/lib/dates/israel-week";
import { isValidEffectiveDateISO } from "@/lib/dates/effective-date";
import { parseIlsInputToAgorot } from "@/lib/money/parse-ils";
import { parseRecurringForm } from "@/lib/finance/recurring-input";
import {
  approveOccurrence,
  cancelRecurring,
  createRecurring,
  pauseRecurring,
  resumeRecurring,
  skipNextRecurring,
  skipOccurrence,
  updateRecurring,
  type RecurringResult,
} from "@/lib/finance/recurring-service";

function revalidateRecurring() {
  revalidatePath("/");
  revalidatePath("/recurring");
  revalidatePath("/transactions");
  revalidatePath("/budgets");
}

async function withSession<T extends RecurringResult>(
  run: (householdId: string, todayISO: string) => Promise<T>,
): Promise<RecurringResult> {
  const session = await requireServerSession();
  await connectDatabase();
  const result = await run(session.householdId, israelCalendarDateISO());
  if (result.ok) revalidateRecurring();
  return result.ok ? { ok: true } : { ok: false, errorHe: result.errorHe };
}

export async function createRecurringAction(formData: FormData): Promise<RecurringResult> {
  return withSession(async (householdId, todayISO) => {
    await ensureDefaultCategories(householdId);
    const parsed = parseRecurringForm(formData, todayISO);
    if (!parsed.ok) return parsed;
    return createRecurring(householdId, parsed.input, todayISO);
  });
}

export async function updateRecurringAction(
  recurringId: string,
  formData: FormData,
): Promise<RecurringResult> {
  return withSession(async (householdId, todayISO) => {
    const parsed = parseRecurringForm(formData, todayISO);
    if (!parsed.ok) return parsed;
    return updateRecurring(householdId, recurringId, parsed.input, todayISO);
  });
}

export async function pauseRecurringAction(recurringId: string): Promise<RecurringResult> {
  return withSession((householdId, todayISO) =>
    pauseRecurring(householdId, recurringId, todayISO),
  );
}

export async function resumeRecurringAction(recurringId: string): Promise<RecurringResult> {
  return withSession((householdId, todayISO) =>
    resumeRecurring(householdId, recurringId, todayISO),
  );
}

export async function skipNextRecurringAction(
  recurringId: string,
  expectedDateISO: string,
): Promise<RecurringResult> {
  return withSession(async (householdId, todayISO) => {
    if (!isValidEffectiveDateISO(expectedDateISO)) {
      return { ok: false, errorHe: "תאריך לא תקין" };
    }
    return skipNextRecurring(householdId, recurringId, expectedDateISO, todayISO);
  });
}

export async function cancelRecurringAction(recurringId: string): Promise<RecurringResult> {
  return withSession((householdId) => cancelRecurring(householdId, recurringId));
}

export async function approveOccurrenceAction(
  occurrenceId: string,
  formData: FormData,
): Promise<RecurringResult> {
  return withSession(async (householdId) => {
    const amount = parseIlsInputToAgorot(String(formData.get("amount") ?? ""));
    if (!amount.ok) return { ok: false, errorHe: amount.errorHe };
    const categoryId = String(formData.get("categoryId") ?? "").trim();
    if (!mongoose.isValidObjectId(categoryId)) {
      return { ok: false, errorHe: "יש לבחור קטגוריה" };
    }
    return approveOccurrence(householdId, occurrenceId, {
      amountAgorot: amount.agorot,
      categoryId,
    });
  });
}

export async function skipOccurrenceAction(occurrenceId: string): Promise<RecurringResult> {
  return withSession((householdId) => skipOccurrence(householdId, occurrenceId));
}