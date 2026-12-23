"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { connectDatabase } from "@/lib/db/connect";
import { CategoryModel } from "@/lib/db/models/Category";
import { requireServerSession } from "@/lib/auth/session";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import { ensureDefaultCategories } from "@/lib/categories/ensure-defaults";

export type CategoryDTO = {
  id: string;
  nameHe: string;
  iconKey: string;
  color: string;
  kinds: TransactionKind[];
  archived: boolean;
  seedKey?: string;
};

export type CategoryActionResult =
  | { ok: true }
  | { ok: false; errorHe: string };

function parseKinds(raw: FormData): TransactionKind[] | null {
  const values = raw.getAll("kinds") as string[];
  const kinds = values.filter(
    (k): k is TransactionKind =>
      k === "income" ||
      k === "expense" ||
      k === "savings" ||
      k === "investment",
  );
  return kinds.length > 0 ? kinds : null;
}

export async function listCategories(): Promise<CategoryDTO[]> {
  const session = await requireServerSession();
  await connectDatabase();
  await ensureDefaultCategories(session.householdId);

  const docs = await CategoryModel.find({
    householdId: new mongoose.Types.ObjectId(session.householdId),
  })
    .sort({ archived: 1, nameHe: 1 })
    .lean();

  return docs.map((c) => ({
    id: String(c._id),
    nameHe: c.nameHe,
    iconKey: c.iconKey,
    color: c.color,
    kinds: c.kinds as TransactionKind[],
    archived: c.archived,
    seedKey: c.seedKey ?? undefined,
  }));
}

export async function listActiveCategoriesForKind(
  kind: TransactionKind,
): Promise<CategoryDTO[]> {
  const all = await listCategories();
  return all.filter((c) => !c.archived && c.kinds.includes(kind));
}

export async function createCategoryAction(
  formData: FormData,
): Promise<CategoryActionResult> {
  const session = await requireServerSession();
  const nameHe = String(formData.get("nameHe") ?? "").trim();
  const iconKey = String(formData.get("iconKey") ?? "circle").trim();
  const color = String(formData.get("color") ?? "#94A3B8").trim();
  const kinds = parseKinds(formData);

  if (nameHe.length < 2) return { ok: false, errorHe: "שם קטגוריה קצר מדי" };
  if (!kinds) return { ok: false, errorHe: "בחרו לפחות סוג תנועה אחד" };

  await connectDatabase();
  await CategoryModel.create({
    householdId: new mongoose.Types.ObjectId(session.householdId),
    nameHe,
    iconKey,
    color,
    kinds,
    archived: false,
  });

  revalidatePath("/categories");
  revalidatePath("/");
  return { ok: true };
}

export async function updateCategoryAction(
  categoryId: string,
  formData: FormData,
): Promise<CategoryActionResult> {
  const session = await requireServerSession();
  const nameHe = String(formData.get("nameHe") ?? "").trim();
  const iconKey = String(formData.get("iconKey") ?? "circle").trim();
  const color = String(formData.get("color") ?? "#94A3B8").trim();
  const kinds = parseKinds(formData);
  if (nameHe.length < 2) return { ok: false, errorHe: "שם קטגוריה קצר מדי" };
  if (!kinds) return { ok: false, errorHe: "בחרו לפחות סוג תנועה אחד" };

  await connectDatabase();
  const updated = await CategoryModel.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(categoryId),
      householdId: new mongoose.Types.ObjectId(session.householdId),
    },
    { $set: { nameHe, iconKey, color, kinds } },
    { new: true },
  );
  if (!updated) return { ok: false, errorHe: "קטגוריה לא נמצאה" };

  revalidatePath("/categories");
  revalidatePath("/");
  return { ok: true };
}

export async function archiveCategoryAction(
  categoryId: string,
): Promise<CategoryActionResult> {
  const session = await requireServerSession();
  await connectDatabase();
  const updated = await CategoryModel.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(categoryId),
      householdId: new mongoose.Types.ObjectId(session.householdId),
    },
    { $set: { archived: true } },
  );
  if (!updated) return { ok: false, errorHe: "קטגוריה לא נמצאה" };

  revalidatePath("/categories");
  return { ok: true };
}