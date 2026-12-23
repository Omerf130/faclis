import type { TransactionKind } from "@/lib/domain/transaction-types";
import { TRANSACTION_KIND_LABELS } from "@/lib/domain/transaction-types";
import styles from "./TransactionKindPill.module.scss";

export function TransactionKindPill({ kind }: { kind: TransactionKind }) {
  return (
    <span className={[styles.pill, styles[kind]].join(" ")}>
      {TRANSACTION_KIND_LABELS[kind]}
    </span>
  );
}