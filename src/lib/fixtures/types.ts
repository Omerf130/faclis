import type { TransactionKind } from "@/lib/domain/transaction-types";
import type { Agorot } from "@/lib/domain/money";

export type SampleTransactionStatus = "completed" | "scheduled";

export type SampleTransaction = {
  id: string;
  kind: TransactionKind;
  amountAgorot: Agorot;
  /** Calendar date YYYY-MM-DD (Asia/Jerusalem reporting) */
  effectiveDateISO: string;
  description: string;
  categoryId?: string;
  weeklyBudgetId?: string;
  status: SampleTransactionStatus;
};

export type MonthlyCategoryBudget = {
  categoryId: string;
  allocatedAgorot: Agorot;
};

export type UpcomingRecurring = {
  id: string;
  kind: TransactionKind;
  amountAgorot: Agorot;
  scheduledDateISO: string;
  description: string;
};