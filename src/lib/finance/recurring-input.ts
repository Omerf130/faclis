import mongoose from "mongoose";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import type { Agorot } from "@/lib/domain/money";
import { parseIlsInputToAgorot } from "@/lib/money/parse-ils";
import { addDaysISO } from "@/lib/dates/israel-week";
import {
  RECURRING_FREQUENCIES,
  validateRecurrenceRule,
  type RecurringFrequency,
  type RecurringRegistrationMode,
} from "@/lib/finance/recurring-core";

export type RecurringInput = {
  kind: TransactionKind;
  description: string;
  categoryId: string;
  amountAgorot: Agorot;
  frequency: RecurringFrequency;
  weekday: number | null;
  dayOfMonth: number | null;
  startDateISO: string;
  registrationMode: RecurringRegistrationMode;
  weeklyBudgetEnabled: boolean;
};

const MAX_PAST_START_DAYS = 366;
const MAX_FUTURE_START_DAYS = 5 * 366;

function parseKind(raw: unknown): TransactionKind | null {
  return raw === "income" ||
    raw === "expense" ||
    raw === "savings" ||
    raw === "investment"
    ? raw
    : null;
}

function parseIntField(raw: FormDataEntryValue | null): number | null {
  if (raw === null || String(raw).trim() === "") return null;
  const n = Number(raw);
  return Number.isInteger(n) ? n : null;
}

export function parseRecurringForm(
  formData: FormData,
  todayISO: string,
): { ok: true; input: RecurringInput } | { ok: false; errorHe: string } {
  const kind = parseKind(formData.get("kind"));
  if (!kind) return { ok: false, errorHe: "סוג תנועה לא תקין" };

  const description = String(formData.get("description") ?? "").trim();
  if (description.length < 1) return { ok: false, errorHe: "יש להזין שם לתנועה" };
  if (description.length > 200) return { ok: false, errorHe: "השם ארוך מדי" };

  const categoryId = String(formData.get("categoryId") ?? "").trim();
  if (!mongoose.isValidObjectId(categoryId)) {
    return { ok: false, errorHe: "יש לבחור קטגוריה" };
  }

  const amount = parseIlsInputToAgorot(String(formData.get("amount") ?? ""));
  if (!amount.ok) return { ok: false, errorHe: amount.errorHe };

  const frequency = String(formData.get("frequency") ?? "") as RecurringFrequency;
  if (!RECURRING_FREQUENCIES.includes(frequency)) {
    return { ok: false, errorHe: "תדירות לא תקינה" };
  }
  const weekday =
    frequency === "weekly" ? parseIntField(formData.get("weekday")) : null;
  const dayOfMonth =
    frequency === "weekly" ? null : parseIntField(formData.get("dayOfMonth"));
  const startDateISO = String(formData.get("startDateISO") ?? "").trim();

  const rule = validateRecurrenceRule({ frequency, startDateISO, weekday, dayOfMonth });
  if (!rule.ok) return rule;

  if (startDateISO < addDaysISO(todayISO, -MAX_PAST_START_DAYS)) {
    return { ok: false, errorHe: "תאריך ההתחלה יכול להיות עד שנה אחורה" };
  }
  if (startDateISO > addDaysISO(todayISO, MAX_FUTURE_START_DAYS)) {
    return { ok: false, errorHe: "תאריך ההתחלה רחוק מדי בעתיד" };
  }

  const modeRaw = formData.get("registrationMode");
  if (modeRaw !== "automatic" && modeRaw !== "manual") {
    return { ok: false, errorHe: "יש לבחור אופן רישום" };
  }

  const weeklyBudgetEnabled = formData.get("weeklyBudgetEnabled") === "on";
  if (kind === "income" && weeklyBudgetEnabled) {
    return { ok: false, errorHe: "לא ניתן לשייך הכנסות לתקציב שבועי" };
  }

  return {
    ok: true,
    input: {
      kind,
      description,
      categoryId,
      amountAgorot: amount.agorot,
      frequency,
      weekday,
      dayOfMonth,
      startDateISO,
      registrationMode: modeRaw,
      weeklyBudgetEnabled,
    },
  };
}