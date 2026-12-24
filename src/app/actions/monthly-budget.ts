"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { connectDatabase } from "@/lib/db/connect";
import { CategoryModel } from "@/lib/db/models/Category";
import { MonthlyCategoryPlanDefaultModel } from "@/lib/db/models/MonthlyCategoryPlanDefault";
import { MonthlyCategoryPlanOverrideModel } from "@/lib/db/models/MonthlyCategoryPlanOverride";
import { MonthlyBudgetSummaryDismissalModel } from "@/lib/db/models/MonthlyBudgetSummaryDismissal";
import { requireCurrentUser } from "@/lib/auth/current-user";
import { parseIlsInputToAgorot } from "@/lib/money/parse-ils";
import {
  getCurrentReportingMonth,
  reportingMonthToKey,
} from "@/lib/dates/reporting-month";
import {
  buildMonthlyBudgetSnapshot,
  isValidMonthKey,
} from "@/lib/finance/monthly-budget-service";
import type { MonthlyBudgetSnapshot } from "@/lib/finance/monthly-budget-service";
import { touchMonthlyCategoryConfigLock } from "@/lib/finance/monthly-config-lock";
import type { TransactionKind } from "@/lib/domain/transaction-types";

export type MonthlyBudgetActionResult =
  | { ok: true }
  | { ok: false; errorHe: string };

function revalidateMonthly() {
  revalidatePath("/");
  revalidatePath("/budgets");
}

function hid(id: string) {
  return new mongoose.Types.ObjectId(id);
}

const PLAN_KIND: Record<"expense" | "savings" | "investment", TransactionKind> =
  {
    expense: "expense",
    savings: "savings",
    investment: "investment",
  };

async function validateCategoryForPlan(
  householdId: string,
  categoryId: string,
  planKind: keyof typeof PLAN_KIND,
): Promise<{ ok: true } | { ok: false; errorHe: string }> {
  await connectDatabase();
  const required = PLAN_KIND[planKind];
  const cat = await CategoryModel.findOne({
    _id: hid(categoryId),
    householdId: hid(householdId),
  }).lean();
  if (!cat) return { ok: false, errorHe: "קטגוריה לא נמצאה" };
  if (!cat.kinds.includes(required)) {
    return { ok: false, errorHe: "סוג הקטגוריה אינו תואם להגדרה" };
  }
  return { ok: true };
}

export async function getMonthlyBudgetSnapshot(
  monthKey: string,
): Promise<MonthlyBudgetSnapshot> {
  const user = await requireCurrentUser();
  return buildMonthlyBudgetSnapshot(user.householdId, monthKey);
}

export async function setDefaultMonthlyPlanAction(
  formData: FormData,
): Promise<MonthlyBudgetActionResult> {
  const user = await requireCurrentUser();
  const categoryId = String(formData.get("categoryId") ?? "").trim();
  const planKind = String(formData.get("planKind") ?? "").trim();
  if (
    planKind !== "expense" &&
    planKind !== "savings" &&
    planKind !== "investment"
  ) {
    return { ok: false, errorHe: "סוג תכנון לא תקין" };
  }
  const catOk = await validateCategoryForPlan(
    user.householdId,
    categoryId,
    planKind,
  );
  if (!catOk.ok) return catOk;

  const parsed = parseIlsInputToAgorot(String(formData.get("amount") ?? ""));
  if (!parsed.ok) return { ok: false, errorHe: parsed.errorHe };

  const effectiveFrom =
    String(formData.get("effectiveFromMonthKey") ?? "").trim() ||
    reportingMonthToKey(getCurrentReportingMonth(new Date()));
  if (!isValidMonthKey(effectiveFrom)) {
    return { ok: false, errorHe: "חודש תחילה לא תקין" };
  }

  await connectDatabase();
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await touchMonthlyCategoryConfigLock(
        user.householdId,
        categoryId,
        session,
      );
      await MonthlyCategoryPlanDefaultModel.create(
        [
          {
            householdId: hid(user.householdId),
            categoryId: hid(categoryId),
            effectiveFromMonthKey: effectiveFrom,
            amountAgorot: parsed.agorot,
            enabled: true,
          },
        ],
        { session },
      );
    });
  } finally {
    await session.endSession();
  }

  revalidateMonthly();
  return { ok: true };
}

export async function setMonthOverridePlanAction(
  formData: FormData,
): Promise<MonthlyBudgetActionResult> {
  const user = await requireCurrentUser();
  const categoryId = String(formData.get("categoryId") ?? "").trim();
  const planKind = String(formData.get("planKind") ?? "").trim();
  if (
    planKind !== "expense" &&
    planKind !== "savings" &&
    planKind !== "investment"
  ) {
    return { ok: false, errorHe: "סוג תכנון לא תקין" };
  }
  const catOk = await validateCategoryForPlan(
    user.householdId,
    categoryId,
    planKind,
  );
  if (!catOk.ok) return catOk;

  const monthKey = String(formData.get("monthKey") ?? "").trim();
  if (!isValidMonthKey(monthKey)) {
    return { ok: false, errorHe: "חודש לא תקין" };
  }

  const parsed = parseIlsInputToAgorot(String(formData.get("amount") ?? ""));
  if (!parsed.ok) return { ok: false, errorHe: parsed.errorHe };

  await connectDatabase();
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await touchMonthlyCategoryConfigLock(
        user.householdId,
        categoryId,
        session,
      );
      await MonthlyCategoryPlanOverrideModel.findOneAndUpdate(
        {
          householdId: hid(user.householdId),
          categoryId: hid(categoryId),
          monthKey,
        },
        {
          householdId: hid(user.householdId),
          categoryId: hid(categoryId),
          monthKey,
          amountAgorot: parsed.agorot,
          enabled: true,
        },
        { upsert: true, session },
      );
    });
  } finally {
    await session.endSession();
  }

  revalidateMonthly();
  return { ok: true };
}

export async function resetMonthOverridePlanAction(
  categoryId: string,
  monthKey: string,
): Promise<MonthlyBudgetActionResult> {
  const user = await requireCurrentUser();
  if (!isValidMonthKey(monthKey)) {
    return { ok: false, errorHe: "חודש לא תקין" };
  }
  await connectDatabase();
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await touchMonthlyCategoryConfigLock(
        user.householdId,
        categoryId,
        session,
      );
      await MonthlyCategoryPlanOverrideModel.deleteOne(
        {
          householdId: hid(user.householdId),
          categoryId: hid(categoryId),
          monthKey,
        },
        { session },
      );
    });
  } finally {
    await session.endSession();
  }
  revalidateMonthly();
  return { ok: true };
}

export async function disableDefaultMonthlyPlanAction(
  formData: FormData,
): Promise<MonthlyBudgetActionResult> {
  const user = await requireCurrentUser();
  const categoryId = String(formData.get("categoryId") ?? "").trim();
  const effectiveFrom = String(formData.get("effectiveFromMonthKey") ?? "").trim();
  if (!isValidMonthKey(effectiveFrom)) {
    return { ok: false, errorHe: "חודש תחילה לא תקין" };
  }

  await connectDatabase();
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await touchMonthlyCategoryConfigLock(
        user.householdId,
        categoryId,
        session,
      );
      await MonthlyCategoryPlanDefaultModel.create(
        [
          {
            householdId: hid(user.householdId),
            categoryId: hid(categoryId),
            effectiveFromMonthKey: effectiveFrom,
            amountAgorot: 0,
            enabled: false,
          },
        ],
        { session },
      );
    });
  } finally {
    await session.endSession();
  }
  revalidateMonthly();
  return { ok: true };
}

export async function dismissPreviousMonthBudgetSummaryAction(
  sourceMonthKey: string,
): Promise<MonthlyBudgetActionResult> {
  const user = await requireCurrentUser();
  if (!isValidMonthKey(sourceMonthKey)) {
    return { ok: false, errorHe: "חודש לא תקין" };
  }
  await connectDatabase();
  await MonthlyBudgetSummaryDismissalModel.findOneAndUpdate(
    {
      householdId: hid(user.householdId),
      sourceMonthKey,
    },
    {
      householdId: hid(user.householdId),
      sourceMonthKey,
    },
    { upsert: true },
  );
  revalidateMonthly();
  return { ok: true };
}

export async function listEligibleCategoriesForPlan(planKind: keyof typeof PLAN_KIND) {
  const user = await requireCurrentUser();
  await connectDatabase();
  const kind = PLAN_KIND[planKind];
  const cats = await CategoryModel.find({
    householdId: hid(user.householdId),
    kinds: kind,
    archived: false,
  })
    .sort({ nameHe: 1 })
    .lean();
  return cats.map((c) => ({
    id: String(c._id),
    nameHe: c.nameHe,
    iconKey: c.iconKey,
    color: c.color,
  }));
}