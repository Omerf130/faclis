import mongoose, { type ClientSession } from "mongoose";
import { connectDatabase } from "@/lib/db/connect";
import { CategoryModel } from "@/lib/db/models/Category";
import { DEFAULT_CATEGORY_SEEDS } from "@/lib/categories/defaults";

export async function ensureDefaultCategories(
  householdId: string,
  options?: { session?: ClientSession },
): Promise<void> {
  await connectDatabase();
  const hid = new mongoose.Types.ObjectId(householdId);

  for (const seed of DEFAULT_CATEGORY_SEEDS) {
    await CategoryModel.updateOne(
      { householdId: hid, seedKey: seed.seedKey },
      {
        $setOnInsert: {
          householdId: hid,
          seedKey: seed.seedKey,
          nameHe: seed.nameHe,
          iconKey: seed.iconKey,
          color: seed.color,
          kinds: seed.kinds,
          archived: false,
        },
      },
      { upsert: true, session: options?.session },
    );
  }
}