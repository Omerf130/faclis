"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { connectDatabase } from "@/lib/db/connect";
import { TransactionModel } from "@/lib/db/models/Transaction";
import { CategoryModel } from "@/lib/db/models/Category";
import { requireServerSession } from "@/lib/auth/session";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import { parseIlsInputToAgorot } from "@/lib/money/parse-ils";
import {
  assertEffectiveDateNotFuture,
  isValidEffectiveDateISO,
} from "@/lib/dates/effective-date";
import { effectiveDateToMonthKey } from "@/lib/finance/month-key";
import { ensureDefaultCategories } from "@/lib/categories/ensure-defaults";
import { parseWeeklyAllocationFromForm } from "@/lib/finance/weekly-allocation";
import { runWeeklyAssignedMutation } from "@/lib/finance/weekly-assigned-mutation";

export type ActionResult =
  | { ok: true }
  | { ok: false; errorHe: string };

export type TransactionRow = {
  id: string;
  kind: TransactionKind;
  amountAgorot: number;
  description: string;
  categoryId: string;
  categoryNameHe: string;
  effectiveDateISO: string;
  notes?: string;
  weeklyBudgetWeekSunday?: string;
};

function parseKind(raw: unknown): TransactionKind | null {
  if (
    raw === "income" ||
    raw === "expense" ||
    raw === "savings" ||
    raw === "investment"
  ) {
    return raw;
  }
  return null;
}

async function validateCategoryForKind(
  householdId: string,
  categoryId: string,
  kind: TransactionKind,
): Promise<{ ok: true } | { ok: false; errorHe: string }> {
  await connectDatabase();
  const cat = await CategoryModel.findOne({
    _id: new mongoose.Types.ObjectId(categoryId),
    householdId: new mongoose.Types.ObjectId(householdId),
  }).lean();
  if (!cat) return { ok: false, errorHe: "קטגוריה לא נמצאה" };
  if (cat.archived) {
    return { ok: false, errorHe: "קטגוריה בארכיון — בחרו קטגוריה פעילה" };
  }
  if (!cat.kinds.includes(kind)) {
    return { ok: false, errorHe: "הקטגוריה אינה תואמת לסוג התנועה" };
  }
  return { ok: true };
}

function parseTransactionForm(formData: FormData):
  | {
      ok: true;
      kind: TransactionKind;
      agorot: number;
      description: string;
      categoryId: string;
      effectiveDateISO: string;
      notes?: string;
      weeklyBudgetId?: string;
    }
  | { ok: false; errorHe: string } {
  const kind = parseKind(formData.get("kind"));
  if (!kind) return { ok: false, errorHe: "סוג תנועה לא תקין" };

  const amount = parseIlsInputToAgorot(String(formData.get("amount") ?? ""));
  if (!amount.ok) return { ok: false, errorHe: amount.errorHe };

  const description = String(formData.get("description") ?? "").trim();
  if (description.length < 1) return { ok: false, errorHe: "יש להזין תיאור" };
  if (description.length > 200) {
    return { ok: false, errorHe: "התיאור ארוך מדי" };
  }

  const categoryId = String(formData.get("categoryId") ?? "").trim();
  if (!categoryId) return { ok: false, errorHe: "יש לבחור קטגוריה" };

  const effectiveDateISO = String(formData.get("effectiveDateISO") ?? "").trim();
  if (!isValidEffectiveDateISO(effectiveDateISO)) {
    return { ok: false, errorHe: "תאריך לא תקין" };
  }

  const future = assertEffectiveDateNotFuture(effectiveDateISO);
  if (!future.ok) return { ok: false, errorHe: future.errorHe };

  const notesRaw = String(formData.get("notes") ?? "").trim();
  const notes = notesRaw.length > 0 ? notesRaw.slice(0, 500) : undefined;

  const weekly = parseWeeklyAllocationFromForm(formData, kind);
  if (!weekly.ok) return { ok: false, errorHe: weekly.errorHe };

  return {
    ok: true,
    kind,
    agorot: amount.agorot,
    description,
    categoryId,
    effectiveDateISO,
    notes,
    weeklyBudgetId: weekly.weeklyBudgetId,
  };
}

function revalidateFinancialPaths(monthKey: string) {
  revalidatePath("/");
  revalidatePath("/budgets");
  revalidatePath(`/budgets?month=${monthKey}`);
  revalidatePath(`/transactions?month=${monthKey}`);
  revalidatePath(`/transactions`);
}

export async function createTransactionAction(
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireServerSession();
  const parsed = parseTransactionForm(formData);
  if (!parsed.ok) return { ok: false, errorHe: parsed.errorHe };

  const catOk = await validateCategoryForKind(
    session.householdId,
    parsed.categoryId,
    parsed.kind,
  );
  if (!catOk.ok) return { ok: false, errorHe: catOk.errorHe };

  await connectDatabase();
  await ensureDefaultCategories(session.householdId);

  await runWeeklyAssignedMutation(
    session.householdId,
    [parsed.weeklyBudgetId],
    async ({ session: dbSession }) => {
      await TransactionModel.create(
        [
          {
            householdId: new mongoose.Types.ObjectId(session.householdId),
            kind: parsed.kind,
            amountAgorot: parsed.agorot,
            description: parsed.description,
            categoryId: new mongoose.Types.ObjectId(parsed.categoryId),
            effectiveDateISO: parsed.effectiveDateISO,
            notes: parsed.notes,
            weeklyBudgetId: parsed.weeklyBudgetId,
          },
        ],
        dbSession ? { session: dbSession } : undefined,
      );
    },
  );

  revalidateFinancialPaths(effectiveDateToMonthKey(parsed.effectiveDateISO));
  return { ok: true };
}

export async function updateTransactionAction(
  transactionId: string,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireServerSession();
  const parsed = parseTransactionForm(formData);
  if (!parsed.ok) return { ok: false, errorHe: parsed.errorHe };

  const catOk = await validateCategoryForKind(
    session.householdId,
    parsed.categoryId,
    parsed.kind,
  );
  if (!catOk.ok) return { ok: false, errorHe: catOk.errorHe };

  await connectDatabase();
  const existing = await TransactionModel.findOne({
    _id: new mongoose.Types.ObjectId(transactionId),
    householdId: new mongoose.Types.ObjectId(session.householdId),
  });
  if (!existing) return { ok: false, errorHe: "התנועה לא נמצאה" };

  const prevMonth = effectiveDateToMonthKey(existing.effectiveDateISO);
  const prevWeek = existing.weeklyBudgetId;
  await runWeeklyAssignedMutation(
    session.householdId,
    [prevWeek, parsed.weeklyBudgetId],
    async ({ session: dbSession }) => {
      existing.kind = parsed.kind;
      existing.amountAgorot = parsed.agorot;
      existing.description = parsed.description;
      existing.categoryId = new mongoose.Types.ObjectId(parsed.categoryId);
      existing.effectiveDateISO = parsed.effectiveDateISO;
      existing.notes = parsed.notes;
      if (parsed.kind === "income") {
        existing.weeklyBudgetId = undefined;
      } else {
        existing.weeklyBudgetId = parsed.weeklyBudgetId;
      }
      await existing.save(dbSession ? { session: dbSession } : undefined);
    },
  );

  revalidateFinancialPaths(parsed.effectiveDateISO.slice(0, 7));
  if (prevMonth !== parsed.effectiveDateISO.slice(0, 7)) {
    revalidateFinancialPaths(prevMonth);
  }
  return { ok: true };
}

export async function deleteTransactionAction(
  transactionId: string,
): Promise<ActionResult> {
  const session = await requireServerSession();
  await connectDatabase();
  const existing = await TransactionModel.findOne({
    _id: new mongoose.Types.ObjectId(transactionId),
    householdId: new mongoose.Types.ObjectId(session.householdId),
  });
  if (!existing) return { ok: false, errorHe: "התנועה לא נמצאה" };
  await runWeeklyAssignedMutation(
    session.householdId,
    [existing.weeklyBudgetId],
    async ({ session: dbSession }) => {
      await TransactionModel.findOneAndDelete(
        {
          _id: existing._id,
          householdId: new mongoose.Types.ObjectId(session.householdId),
        },
        dbSession ? { session: dbSession } : undefined,
      );
    },
  );
  revalidateFinancialPaths(effectiveDateToMonthKey(existing.effectiveDateISO));
  return { ok: true };
}

export async function listTransactionsForMonth(
  monthKey: string,
): Promise<TransactionRow[]> {
  const session = await requireServerSession();
  await connectDatabase();
  await ensureDefaultCategories(session.householdId);

  const hid = new mongoose.Types.ObjectId(session.householdId);
  const docs = await TransactionModel.find({
    householdId: hid,
    effectiveDateISO: {
      $gte: `${monthKey}-01`,
      $lte: monthEnd(monthKey),
    },
  })
    .sort({ effectiveDateISO: -1, _id: -1 })
    .lean();

  const categoryIds = [...new Set(docs.map((d) => String(d.categoryId)))];
  const categories = await CategoryModel.find({
    householdId: hid,
    _id: { $in: categoryIds.map((id) => new mongoose.Types.ObjectId(id)) },
  }).lean();
  const nameById = new Map(
    categories.map((c) => [String(c._id), c.nameHe] as const),
  );

  return docs.map((t) => ({
    id: String(t._id),
    kind: t.kind,
    amountAgorot: t.amountAgorot,
    description: t.description,
    categoryId: String(t.categoryId),
    categoryNameHe: nameById.get(String(t.categoryId)) ?? "ללא קטגוריה",
    effectiveDateISO: t.effectiveDateISO,
    notes: t.notes ?? undefined,
    weeklyBudgetWeekSunday: t.weeklyBudgetId ?? undefined,
  }));
}

function monthEnd(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0));
  const day = String(last.getUTCDate()).padStart(2, "0");
  return `${y}-${String(m).padStart(2, "0")}-${day}`;
}