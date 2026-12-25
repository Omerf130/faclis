import mongoose from "mongoose";
import { z } from "zod";
import { isValidEffectiveDateISO } from "@/lib/dates/effective-date";
import { israelCalendarDateISO } from "@/lib/dates/israel-week";
import { connectDatabase } from "@/lib/db/connect";
import { CategoryModel } from "@/lib/db/models/Category";
import { TransactionModel } from "@/lib/db/models/Transaction";
import type { Agorot } from "@/lib/domain/money";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import { validateCustomRange } from "@/lib/reports/report-period";

export const REPORT_TRANSACTIONS_PAGE_SIZE = 25;

const filters = z.strictObject({
  categoryId: z.string().regex(/^[a-f\d]{24}$/i),
  kind: z.enum(["income", "expense", "savings", "investment"]),
  from: z.string(),
  to: z.string(),
  cursor: z.string().regex(/^\d{4}-\d{2}-\d{2}:[a-f\d]{24}$/i).optional(),
});

type ReportTransaction = {
  id: string;
  effectiveDateISO: string;
  description: string;
  amountAgorot: Agorot;
  kind: TransactionKind;
};

type Totals = { totalAgorot: number; count: number };

export type ReportTransactionsPage = Totals & {
  categoryNameHe: string;
  rows: ReportTransaction[];
  nextCursor: string | null;
};

type Result =
  | { ok: true; page: ReportTransactionsPage }
  | { ok: false; status: 400 | 404 };

/** householdId comes exclusively from the authenticated user, never from filters. */
export async function getReportTransactions(
  householdId: string,
  input: unknown,
  todayISO = israelCalendarDateISO(),
): Promise<Result> {
  const parsed = filters.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400 };
  const { categoryId, kind, from, to, cursor } = parsed.data;
  if (!validateCustomRange(from, to).ok) return { ok: false, status: 400 };
  const end = to < todayISO ? to : todayISO;
  const [date, id] = cursor?.split(":") ?? [];
  if (cursor && (!isValidEffectiveDateISO(date) || date < from || date > end)) {
    return { ok: false, status: 400 };
  }

  await connectDatabase();
  const household = new mongoose.Types.ObjectId(householdId);
  const category = new mongoose.Types.ObjectId(categoryId);
  // Archived categories still describe registered transactions.
  const doc = await CategoryModel.findOne({ _id: category, householdId: household })
    .select("nameHe kinds")
    .lean();
  if (!doc) return { ok: false, status: 404 };

  const afterCursor = cursor ? {
    $or: [
      { effectiveDateISO: { $lt: date } },
      { effectiveDateISO: date, _id: { $lt: new mongoose.Types.ObjectId(id) } },
    ],
  } : null;

  // Only the rows facet advances. Totals always cover the full elapsed range.
  const [result] = await TransactionModel.aggregate<{
    totals: Totals[];
    rows: ReportTransaction[];
  }>([
    {
      $match: {
        householdId: household,
        categoryId: category,
        kind,
        effectiveDateISO: { $gte: from, $lte: end },
      },
    },
    {
      $facet: {
        totals: [
          { $group: { _id: null, totalAgorot: { $sum: "$amountAgorot" }, count: { $sum: 1 } } },
        ],
        rows: [
          ...(afterCursor ? [{ $match: afterCursor }] : []),
          { $sort: { effectiveDateISO: -1, _id: -1 } },
          { $limit: REPORT_TRANSACTIONS_PAGE_SIZE + 1 },
          {
            $project: {
              _id: 0,
              id: { $toString: "$_id" },
              effectiveDateISO: 1,
              description: 1,
              amountAgorot: 1,
              kind: 1,
            },
          },
        ],
      },
    },
  ]);

  const { count = 0, totalAgorot = 0 } = result.totals[0] ?? {};
  // Category kinds can be edited after registration. Trust actual historical
  // matches, but don't accept an unsupported kind with no matching history.
  if (!count && !doc.kinds.includes(kind)) return { ok: false, status: 404 };
  const rows = result.rows.slice(0, REPORT_TRANSACTIONS_PAGE_SIZE);
  const last = rows.at(-1);
  const nextCursor = last && result.rows.length > rows.length
    ? `${last.effectiveDateISO}:${last.id}`
    : null;
  return { ok: true, page: { categoryNameHe: doc.nameHe, count, totalAgorot, rows, nextCursor } };
}
