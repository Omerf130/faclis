import mongoose from "mongoose";
import { connectDatabase } from "@/lib/db/connect";
import { CategoryModel } from "@/lib/db/models/Category";
import { TransactionModel } from "@/lib/db/models/Transaction";
import {
  RecurringTransactionModel,
  type RecurringTransactionDocument,
} from "@/lib/db/models/RecurringTransaction";
import { RecurringOccurrenceModel } from "@/lib/db/models/RecurringOccurrence";
import type { Agorot } from "@/lib/domain/money";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import {
  addDaysISO,
  israelCalendarDateISO,
  weekSundayContaining,
} from "@/lib/dates/israel-week";
import {
  formatReportingMonthLabel,
  parseReportingMonthKey,
} from "@/lib/dates/reporting-month";
import { touchWeeklyBudgetWeekLock } from "@/lib/finance/weekly-week-lock";
import {
  describeScheduleHe,
  firstOccurrenceOnOrAfter,
  nextOccurrenceAfter,
  occurrencesBetween,
  type RecurrenceRule,
  type RecurringFrequency,
  type RecurringRegistrationMode,
  type RecurringStatus,
} from "@/lib/finance/recurring-core";
import type { RecurringInput } from "@/lib/finance/recurring-input";

export type RecurringResult = { ok: true } | { ok: false; errorHe: string };

const MAX_CONFIGS_PER_PASS = 50;
const MAX_OCCURRENCES_PER_PASS = 120;

function oid(id: string) {
  return new mongoose.Types.ObjectId(id);
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    Boolean(error) &&
    typeof error === "object" &&
    (error as { code?: number }).code === 11000
  );
}

let indexesReady: Promise<unknown> | null = null;

/** Unique indexes back the at-most-once guarantees, so they must exist before writes. */
async function ensureRecurringIndexes(): Promise<void> {
  await connectDatabase();
  indexesReady ??= Promise.all([
    RecurringTransactionModel.init(),
    RecurringOccurrenceModel.init(),
    TransactionModel.init(),
  ]).catch((e) => {
    indexesReady = null;
    throw e;
  });
  await indexesReady;
}

function ruleOf(doc: {
  frequency: RecurringFrequency;
  startDateISO: string;
  weekday?: number | null;
  dayOfMonth?: number | null;
}): RecurrenceRule {
  return {
    frequency: doc.frequency,
    startDateISO: doc.startDateISO,
    weekday: doc.weekday ?? null,
    dayOfMonth: doc.dayOfMonth ?? null,
  };
}

function maxISO(...values: (string | null | undefined)[]): string {
  return values.filter((v): v is string => Boolean(v)).sort().at(-1) ?? "";
}

/** Earliest date the schedule may resume from without backfilling. */
function resumeFromISO(
  rule: RecurrenceRule,
  lastGeneratedDateISO: string | null | undefined,
  todayISO: string,
): string {
  const afterLast = lastGeneratedDateISO
    ? addDaysISO(lastGeneratedDateISO, 1)
    : null;
  return firstOccurrenceOnOrAfter(
    rule,
    maxISO(todayISO, rule.startDateISO, afterLast),
  );
}

async function categoryUsableFor(
  householdId: string,
  categoryId: string,
  kind: TransactionKind,
  session?: mongoose.ClientSession,
): Promise<RecurringResult> {
  if (!mongoose.isValidObjectId(categoryId)) {
    return { ok: false, errorHe: "קטגוריה לא נמצאה" };
  }
  let q = CategoryModel.findOne({ _id: oid(categoryId), householdId: oid(householdId) });
  if (session) q = q.session(session);
  const cat = await q.lean();
  if (!cat) return { ok: false, errorHe: "קטגוריה לא נמצאה" };
  if (cat.archived) {
    return { ok: false, errorHe: "קטגוריה בארכיון — בחרו קטגוריה פעילה" };
  }
  if (!cat.kinds.includes(kind)) {
    return { ok: false, errorHe: "הקטגוריה אינה תואמת לסוג התנועה" };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Processing
// ---------------------------------------------------------------------------

type MaterializeOutcome = { kind: "done"; nextDateISO: string } | { kind: "conflict" };

/**
 * Materializes one scheduled date inside a MongoDB transaction:
 * advances the cursor with a compare-and-set, records the occurrence, and for
 * automatic mode creates the transaction. Any concurrent writer loses the CAS
 * (or hits the unique occurrence / transaction index) and the whole unit aborts.
 */
async function materializeOccurrence(
  householdId: string,
  recurringId: mongoose.Types.ObjectId,
  dateISO: string,
  todayISO: string,
): Promise<MaterializeOutcome> {
  if (dateISO > todayISO) return { kind: "conflict" };
  const session = await mongoose.startSession();
  let outcome = { kind: "conflict" } as MaterializeOutcome;
  try {
    await session.withTransaction(async () => {
      outcome = { kind: "conflict" };
      const before = await RecurringTransactionModel.findOne({
        _id: recurringId,
        householdId: oid(householdId),
        status: "active",
        nextOccurrenceDateISO: dateISO,
      })
        .session(session)
        .lean();
      if (!before) return;

      const nextDateISO = nextOccurrenceAfter(ruleOf(before), dateISO);
      const claimed = await RecurringTransactionModel.updateOne(
        {
          _id: recurringId,
          householdId: oid(householdId),
          status: "active",
          nextOccurrenceDateISO: dateISO,
        },
        {
          $set: { nextOccurrenceDateISO: nextDateISO, lastGeneratedDateISO: dateISO },
          $inc: { revision: 1 },
        },
        { session },
      );
      if (claimed.modifiedCount !== 1) return;

      const categoryOk = (
        await categoryUsableFor(
          householdId,
          String(before.categoryId),
          before.kind,
          session,
        )
      ).ok;
      const weeklyBudgetId =
        before.weeklyBudgetEnabled && before.kind !== "income"
          ? weekSundayContaining(dateISO)
          : undefined;
      const occurrenceId = new mongoose.Types.ObjectId();
      const base = {
        _id: occurrenceId,
        householdId: oid(householdId),
        recurringId,
        scheduledDateISO: dateISO,
        kind: before.kind,
        description: before.description,
        categoryId: before.categoryId,
        amountAgorot: before.amountAgorot,
        weeklyBudgetId,
      };

      if (before.registrationMode === "automatic" && categoryOk) {
        if (weeklyBudgetId) {
          await touchWeeklyBudgetWeekLock(householdId, weeklyBudgetId, session);
        }
        const transactionId = new mongoose.Types.ObjectId();
        await RecurringOccurrenceModel.create(
          [{ ...base, status: "registered", transactionId, resolvedAt: new Date() }],
          { session },
        );
        await TransactionModel.create(
          [
            {
              _id: transactionId,
              householdId: oid(householdId),
              kind: before.kind,
              amountAgorot: before.amountAgorot,
              description: before.description,
              categoryId: before.categoryId,
              effectiveDateISO: dateISO,
              weeklyBudgetId,
              recurringOccurrenceId: occurrenceId,
            },
          ],
          { session },
        );
      } else {
        await RecurringOccurrenceModel.create(
          [
            {
              ...base,
              status: "pending",
              issue: categoryOk ? undefined : "category_unavailable",
            },
          ],
          { session },
        );
      }
      outcome = { kind: "done", nextDateISO };
    });
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    outcome = { kind: "conflict" };
  } finally {
    await session.endSession();
  }
  return outcome;
}

/**
 * Materializes due occurrences (scheduled date ≤ today) for one workspace.
 * Call only after authenticating the request; bounded per pass, so a very long
 * catch-up continues on the next authenticated access.
 */
export async function processDueRecurringOccurrences(
  householdId: string,
  todayISO = israelCalendarDateISO(),
  maxOccurrences = MAX_OCCURRENCES_PER_PASS,
): Promise<{ processed: number }> {
  await ensureRecurringIndexes();
  const due = await RecurringTransactionModel.find({
    householdId: oid(householdId),
    status: "active",
    nextOccurrenceDateISO: { $lte: todayISO },
  })
    .sort({ nextOccurrenceDateISO: 1 })
    .limit(MAX_CONFIGS_PER_PASS)
    .select("_id nextOccurrenceDateISO")
    .lean();

  let processed = 0;
  for (const cfg of due) {
    let dateISO: string | null = cfg.nextOccurrenceDateISO;
    while (dateISO && dateISO <= todayISO && processed < maxOccurrences) {
      const outcome = await materializeOccurrence(
        householdId,
        cfg._id,
        dateISO,
        todayISO,
      );
      if (outcome.kind === "done") {
        processed += 1;
        dateISO = outcome.nextDateISO;
        continue;
      }
      const fresh = await RecurringTransactionModel.findOne({
        _id: cfg._id,
        householdId: oid(householdId),
        status: "active",
      })
        .select("nextOccurrenceDateISO")
        .lean();
      if (!fresh || fresh.nextOccurrenceDateISO === dateISO) break;
      dateISO = fresh.nextOccurrenceDateISO;
    }
    if (processed >= maxOccurrences) break;
  }
  return { processed };
}

/** Page-level hook: failures leave state untouched and are retried next access. */
export async function processDueRecurringSafely(householdId: string): Promise<void> {
  try {
    await processDueRecurringOccurrences(householdId);
  } catch (error) {
    console.error("[recurring] processing failed", error);
  }
}

// ---------------------------------------------------------------------------
// Configuration management
// ---------------------------------------------------------------------------

export async function createRecurring(
  householdId: string,
  input: RecurringInput,
  todayISO = israelCalendarDateISO(),
): Promise<{ ok: true; id: string } | { ok: false; errorHe: string }> {
  await ensureRecurringIndexes();
  const cat = await categoryUsableFor(householdId, input.categoryId, input.kind);
  if (!cat.ok) return cat;

  const rule = ruleOf(input);
  const doc = await RecurringTransactionModel.create({
    householdId: oid(householdId),
    kind: input.kind,
    description: input.description,
    categoryId: oid(input.categoryId),
    amountAgorot: input.amountAgorot,
    frequency: input.frequency,
    weekday: input.weekday ?? undefined,
    dayOfMonth: input.dayOfMonth ?? undefined,
    startDateISO: input.startDateISO,
    registrationMode: input.registrationMode,
    weeklyBudgetEnabled: input.kind !== "income" && input.weeklyBudgetEnabled,
    status: "active",
    nextOccurrenceDateISO: firstOccurrenceOnOrAfter(rule, input.startDateISO),
  });
  await processDueRecurringOccurrences(householdId, todayISO);
  return { ok: true, id: String(doc._id) };
}

async function loadOwnedConfig(householdId: string, recurringId: string) {
  if (!mongoose.isValidObjectId(recurringId)) return null;
  return RecurringTransactionModel.findOne({
    _id: oid(recurringId),
    householdId: oid(householdId),
  }).lean();
}

const NOT_FOUND: RecurringResult = { ok: false, errorHe: "התנועה הקבועה לא נמצאה" };
const CONCURRENT: RecurringResult = {
  ok: false,
  errorHe: "התנועה הקבועה עודכנה במקביל — רעננו ונסו שוב",
};

/** Applies to future occurrences only; registered history is never rewritten. */
export async function updateRecurring(
  householdId: string,
  recurringId: string,
  input: RecurringInput,
  todayISO = israelCalendarDateISO(),
): Promise<RecurringResult> {
  await processDueRecurringOccurrences(householdId, todayISO);
  const current = await loadOwnedConfig(householdId, recurringId);
  if (!current || current.status === "cancelled") return NOT_FOUND;

  const cat = await categoryUsableFor(householdId, input.categoryId, input.kind);
  if (!cat.ok) return cat;

  const rule = ruleOf(input);
  const schedule =
    input.frequency === "weekly"
      ? { set: { weekday: input.weekday }, unset: { dayOfMonth: 1 } }
      : { set: { dayOfMonth: input.dayOfMonth }, unset: { weekday: 1 } };
  const res = await RecurringTransactionModel.updateOne(
    {
      _id: current._id,
      householdId: oid(householdId),
      status: current.status,
      revision: current.revision ?? 0,
    },
    {
      $set: {
        kind: input.kind,
        description: input.description,
        categoryId: oid(input.categoryId),
        amountAgorot: input.amountAgorot,
        frequency: input.frequency,
        ...schedule.set,
        startDateISO: input.startDateISO,
        registrationMode: input.registrationMode,
        weeklyBudgetEnabled: input.kind !== "income" && input.weeklyBudgetEnabled,
        nextOccurrenceDateISO: resumeFromISO(
          rule,
          current.lastGeneratedDateISO,
          todayISO,
        ),
      },
      $unset: schedule.unset,
      $inc: { revision: 1 },
    },
  );
  return res.modifiedCount === 1 ? { ok: true } : CONCURRENT;
}

export async function pauseRecurring(
  householdId: string,
  recurringId: string,
  todayISO = israelCalendarDateISO(),
): Promise<RecurringResult> {
  await processDueRecurringOccurrences(householdId, todayISO);
  if (!mongoose.isValidObjectId(recurringId)) return NOT_FOUND;
  const res = await RecurringTransactionModel.updateOne(
    { _id: oid(recurringId), householdId: oid(householdId), status: "active" },
    { $set: { status: "paused", pausedAt: new Date() }, $inc: { revision: 1 } },
  );
  return res.modifiedCount === 1 ? { ok: true } : NOT_FOUND;
}

/** Resumes from today forward — dates that fell inside the pause are not backfilled. */
export async function resumeRecurring(
  householdId: string,
  recurringId: string,
  todayISO = israelCalendarDateISO(),
): Promise<RecurringResult> {
  const current = await loadOwnedConfig(householdId, recurringId);
  if (!current || current.status !== "paused") return NOT_FOUND;
  const res = await RecurringTransactionModel.updateOne(
    {
      _id: current._id,
      householdId: oid(householdId),
      status: "paused",
      revision: current.revision ?? 0,
    },
    {
      $set: {
        status: "active",
        nextOccurrenceDateISO: resumeFromISO(
          ruleOf(current),
          current.lastGeneratedDateISO,
          todayISO,
        ),
      },
      $unset: { pausedAt: 1 },
      $inc: { revision: 1 },
    },
  );
  if (res.modifiedCount !== 1) return CONCURRENT;
  await processDueRecurringOccurrences(householdId, todayISO);
  return { ok: true };
}

/** `expectedDateISO` makes repeated submissions idempotent: only one skip can win. */
export async function skipNextRecurring(
  householdId: string,
  recurringId: string,
  expectedDateISO: string,
  todayISO = israelCalendarDateISO(),
): Promise<RecurringResult> {
  await processDueRecurringOccurrences(householdId, todayISO);
  const current = await loadOwnedConfig(householdId, recurringId);
  if (!current || current.status !== "active") return NOT_FOUND;
  if (current.nextOccurrenceDateISO !== expectedDateISO) return CONCURRENT;

  const session = await mongoose.startSession();
  let ok = false;
  try {
    await session.withTransaction(async () => {
      ok = false;
      const claimed = await RecurringTransactionModel.updateOne(
        {
          _id: current._id,
          householdId: oid(householdId),
          status: "active",
          nextOccurrenceDateISO: expectedDateISO,
          revision: current.revision ?? 0,
        },
        {
          $set: {
            nextOccurrenceDateISO: nextOccurrenceAfter(ruleOf(current), expectedDateISO),
            lastGeneratedDateISO: expectedDateISO,
          },
          $inc: { revision: 1 },
        },
        { session },
      );
      if (claimed.modifiedCount !== 1) return;
      await RecurringOccurrenceModel.create(
        [
          {
            householdId: oid(householdId),
            recurringId: current._id,
            scheduledDateISO: expectedDateISO,
            kind: current.kind,
            description: current.description,
            categoryId: current.categoryId,
            amountAgorot: current.amountAgorot,
            status: "skipped",
            resolvedAt: new Date(),
          },
        ],
        { session },
      );
      ok = true;
    });
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    ok = false;
  } finally {
    await session.endSession();
  }
  return ok ? { ok: true } : CONCURRENT;
}

/** Stops future occurrences; history and pending occurrences are kept. */
export async function cancelRecurring(
  householdId: string,
  recurringId: string,
): Promise<RecurringResult> {
  if (!mongoose.isValidObjectId(recurringId)) return NOT_FOUND;
  await connectDatabase();
  const res = await RecurringTransactionModel.updateOne(
    {
      _id: oid(recurringId),
      householdId: oid(householdId),
      status: { $in: ["active", "paused"] },
    },
    { $set: { status: "cancelled", cancelledAt: new Date() }, $inc: { revision: 1 } },
  );
  return res.modifiedCount === 1 ? { ok: true } : NOT_FOUND;
}

// ---------------------------------------------------------------------------
// Pending occurrences
// ---------------------------------------------------------------------------

const ALREADY_HANDLED: RecurringResult = {
  ok: false,
  errorHe: "המופע כבר טופל",
};

/**
 * Registers exactly one transaction for a pending occurrence. The amount and
 * category apply to this occurrence only; the configuration is unchanged.
 */
export async function approveOccurrence(
  householdId: string,
  occurrenceId: string,
  approval: { amountAgorot: Agorot; categoryId: string },
): Promise<RecurringResult> {
  await ensureRecurringIndexes();
  if (!mongoose.isValidObjectId(occurrenceId)) return NOT_FOUND;
  const occ = await RecurringOccurrenceModel.findOne({
    _id: oid(occurrenceId),
    householdId: oid(householdId),
  }).lean();
  if (!occ) return NOT_FOUND;
  if (occ.status !== "pending") return ALREADY_HANDLED;

  const session = await mongoose.startSession();
  let result: RecurringResult = ALREADY_HANDLED;
  try {
    await session.withTransaction(async () => {
      result = ALREADY_HANDLED;
      const cat = await categoryUsableFor(
        householdId,
        approval.categoryId,
        occ.kind,
        session,
      );
      if (!cat.ok) {
        result = cat;
        return;
      }
      if (occ.weeklyBudgetId) {
        await touchWeeklyBudgetWeekLock(householdId, occ.weeklyBudgetId, session);
      }
      const transactionId = new mongoose.Types.ObjectId();
      const claimed = await RecurringOccurrenceModel.updateOne(
        { _id: occ._id, householdId: oid(householdId), status: "pending" },
        {
          $set: {
            status: "registered",
            amountAgorot: approval.amountAgorot,
            categoryId: oid(approval.categoryId),
            transactionId,
            resolvedAt: new Date(),
          },
          $unset: { issue: 1 },
        },
        { session },
      );
      if (claimed.modifiedCount !== 1) return;
      await TransactionModel.create(
        [
          {
            _id: transactionId,
            householdId: oid(householdId),
            kind: occ.kind,
            amountAgorot: approval.amountAgorot,
            description: occ.description,
            categoryId: oid(approval.categoryId),
            effectiveDateISO: occ.scheduledDateISO,
            weeklyBudgetId: occ.weeklyBudgetId ?? undefined,
            recurringOccurrenceId: occ._id,
          },
        ],
        { session },
      );
      result = { ok: true };
    });
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    result = ALREADY_HANDLED;
  } finally {
    await session.endSession();
  }
  return result;
}

export async function skipOccurrence(
  householdId: string,
  occurrenceId: string,
): Promise<RecurringResult> {
  if (!mongoose.isValidObjectId(occurrenceId)) return NOT_FOUND;
  await connectDatabase();
  const res = await RecurringOccurrenceModel.updateOne(
    { _id: oid(occurrenceId), householdId: oid(householdId), status: "pending" },
    { $set: { status: "skipped", resolvedAt: new Date() } },
  );
  return res.modifiedCount === 1 ? { ok: true } : ALREADY_HANDLED;
}

// ---------------------------------------------------------------------------
// Read models
// ---------------------------------------------------------------------------

export type RecurringConfigRow = {
  id: string;
  kind: TransactionKind;
  description: string;
  categoryId: string;
  categoryNameHe: string;
  categoryIconKey: string;
  categoryAvailable: boolean;
  amountAgorot: Agorot;
  frequency: RecurringFrequency;
  weekday: number | null;
  dayOfMonth: number | null;
  startDateISO: string;
  scheduleLabelHe: string;
  registrationMode: RecurringRegistrationMode;
  weeklyBudgetEnabled: boolean;
  status: Exclude<RecurringStatus, "cancelled">;
  nextOccurrenceDateISO: string | null;
};

export type PendingOccurrenceRow = {
  id: string;
  recurringId: string;
  kind: TransactionKind;
  description: string;
  categoryId: string;
  categoryNameHe: string;
  categoryAvailable: boolean;
  scheduledDateISO: string;
  amountAgorot: Agorot;
};

export type UpcomingRecurringItem = {
  key: string;
  kind: TransactionKind;
  description: string;
  amountAgorot: Agorot;
  scheduledDateISO: string;
  pending: boolean;
};

export type RecurringSnapshot = {
  monthKey: string;
  monthLabelHe: string;
  todayISO: string;
  expected: Record<TransactionKind, Agorot>;
  configs: RecurringConfigRow[];
  pending: PendingOccurrenceRow[];
};

type CategoryInfo = { nameHe: string; iconKey: string; archived: boolean; kinds: string[] };

async function loadCategoryMap(householdId: string): Promise<Map<string, CategoryInfo>> {
  const cats = await CategoryModel.find({ householdId: oid(householdId) })
    .select("nameHe iconKey archived kinds")
    .lean();
  return new Map(
    cats.map((c) => [
      String(c._id),
      { nameHe: c.nameHe, iconKey: c.iconKey, archived: c.archived, kinds: c.kinds },
    ]),
  );
}

function categoryAvailable(
  info: CategoryInfo | undefined,
  kind: TransactionKind,
): boolean {
  return Boolean(info && !info.archived && info.kinds.includes(kind));
}

function monthBounds(monthKey: string): { startISO: string; endISO: string } {
  const [y, m] = monthKey.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { startISO: `${monthKey}-01`, endISO: `${monthKey}-${String(last).padStart(2, "0")}` };
}

type ActiveConfigLean = Pick<
  RecurringTransactionDocument,
  "frequency" | "startDateISO" | "weekday" | "dayOfMonth" | "nextOccurrenceDateISO"
>;

/** Projected (not yet materialized) dates of an active configuration in a range. */
function projectedDates(cfg: ActiveConfigLean, fromISO: string, toISO: string): string[] {
  const from = maxISO(fromISO, cfg.nextOccurrenceDateISO);
  if (from > toISO) return [];
  return occurrencesBetween(ruleOf(cfg), from, toISO);
}

async function loadPendingRows(
  householdId: string,
  categories: Map<string, CategoryInfo>,
  limit: number,
): Promise<PendingOccurrenceRow[]> {
  const docs = await RecurringOccurrenceModel.find({
    householdId: oid(householdId),
    status: "pending",
  })
    .sort({ scheduledDateISO: 1, _id: 1 })
    .limit(limit)
    .lean();
  return docs.map((o) => {
    const info = categories.get(String(o.categoryId));
    return {
      id: String(o._id),
      recurringId: String(o.recurringId),
      kind: o.kind,
      description: o.description,
      categoryId: String(o.categoryId),
      categoryNameHe: info?.nameHe ?? "קטגוריה לא זמינה",
      categoryAvailable: categoryAvailable(info, o.kind),
      scheduledDateISO: o.scheduledDateISO,
      amountAgorot: o.amountAgorot as Agorot,
    };
  });
}

/**
 * Expected amounts for `monthKey`: materialized occurrences (registered at their
 * registered amount, pending at their expected amount) plus projected dates of
 * active configurations. Skipped and cancelled contributions are excluded.
 */
export async function buildRecurringSnapshot(
  householdId: string,
  monthKey: string,
  todayISO = israelCalendarDateISO(),
): Promise<RecurringSnapshot> {
  await connectDatabase();
  const { startISO, endISO } = monthBounds(monthKey);
  const [configs, categories, monthOccurrences] = await Promise.all([
    RecurringTransactionModel.find({
      householdId: oid(householdId),
      status: { $in: ["active", "paused"] },
    })
      .sort({ createdAt: 1 })
      .lean(),
    loadCategoryMap(householdId),
    RecurringOccurrenceModel.find({
      householdId: oid(householdId),
      scheduledDateISO: { $gte: startISO, $lte: endISO },
      status: { $in: ["pending", "registered"] },
    })
      .select("kind amountAgorot")
      .lean(),
  ]);

  const expected: Record<TransactionKind, number> = {
    income: 0,
    expense: 0,
    savings: 0,
    investment: 0,
  };
  for (const o of monthOccurrences) expected[o.kind] += o.amountAgorot;
  for (const c of configs) {
    if (c.status !== "active") continue;
    expected[c.kind] += projectedDates(c, startISO, endISO).length * c.amountAgorot;
  }

  const parsed = parseReportingMonthKey(monthKey);
  return {
    monthKey,
    monthLabelHe: parsed ? formatReportingMonthLabel(parsed) : monthKey,
    todayISO,
    expected: expected as Record<TransactionKind, Agorot>,
    configs: configs.map((c) => {
      const info = categories.get(String(c.categoryId));
      const rule = ruleOf(c);
      return {
        id: String(c._id),
        kind: c.kind,
        description: c.description,
        categoryId: String(c.categoryId),
        categoryNameHe: info?.nameHe ?? "קטגוריה לא זמינה",
        categoryIconKey: info?.iconKey ?? "circle",
        categoryAvailable: categoryAvailable(info, c.kind),
        amountAgorot: c.amountAgorot as Agorot,
        frequency: c.frequency,
        weekday: c.weekday ?? null,
        dayOfMonth: c.dayOfMonth ?? null,
        startDateISO: c.startDateISO,
        scheduleLabelHe: describeScheduleHe(rule),
        registrationMode: c.registrationMode,
        weeklyBudgetEnabled: Boolean(c.weeklyBudgetEnabled),
        status: c.status === "paused" ? "paused" : "active",
        nextOccurrenceDateISO: c.status === "active" ? c.nextOccurrenceDateISO : null,
      };
    }),
    pending: await loadPendingRows(householdId, categories, 200),
  };
}

/** Pending approvals first, then the nearest scheduled dates (next 30 days). */
export async function listUpcomingRecurring(
  householdId: string,
  todayISO = israelCalendarDateISO(),
  limit = 6,
): Promise<UpcomingRecurringItem[]> {
  await connectDatabase();
  const horizonISO = addDaysISO(todayISO, 30);
  const [pendingDocs, configs] = await Promise.all([
    RecurringOccurrenceModel.find({ householdId: oid(householdId), status: "pending" })
      .sort({ scheduledDateISO: 1, _id: 1 })
      .limit(limit)
      .select("kind description amountAgorot scheduledDateISO")
      .lean(),
    RecurringTransactionModel.find({
      householdId: oid(householdId),
      status: "active",
      nextOccurrenceDateISO: { $lte: horizonISO },
    })
      .select("kind description amountAgorot frequency startDateISO weekday dayOfMonth nextOccurrenceDateISO")
      .lean(),
  ]);

  const pending: UpcomingRecurringItem[] = pendingDocs.map((o) => ({
    key: `p-${String(o._id)}`,
    kind: o.kind,
    description: o.description,
    amountAgorot: o.amountAgorot as Agorot,
    scheduledDateISO: o.scheduledDateISO,
    pending: true,
  }));
  const upcoming: UpcomingRecurringItem[] = configs
    .flatMap((c) =>
      projectedDates(c, todayISO, horizonISO).map((d) => ({
        key: `u-${String(c._id)}-${d}`,
        kind: c.kind,
        description: c.description,
        amountAgorot: c.amountAgorot as Agorot,
        scheduledDateISO: d,
        pending: false,
      })),
    )
    .sort((a, b) => a.scheduledDateISO.localeCompare(b.scheduledDateISO));

  return [...pending, ...upcoming].slice(0, limit);
}