import type { TransactionKind } from "@/lib/domain/transaction-types";
import type { Agorot } from "@/lib/domain/money";

/** Transaction effective date drives reporting month (Israel calendar). */
export type TransactionDraft = {
  kind: TransactionKind;
  amountAgorot: Agorot;
  /** ISO date in Asia/Jerusalem semantics */
  effectiveDateISO: string;
  categoryId?: string;
  weeklyBudgetId?: string;
  note?: string;
};