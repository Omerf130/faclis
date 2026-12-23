import type { TransactionKind } from "@/lib/domain/transaction-types";
import type { Agorot } from "@/lib/domain/money";

/** Normalized ledger row for pure financial aggregation (DB or fixtures). */
export type LedgerTransaction = {
  kind: TransactionKind;
  amountAgorot: Agorot;
  effectiveDateISO: string;
  categoryId?: string;
};