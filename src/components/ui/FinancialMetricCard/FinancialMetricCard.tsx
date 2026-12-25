import type { ReactNode } from "react";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import {
  TRANSACTION_KIND_LABELS,
  TRANSACTION_KIND_LABELS_PLURAL,
} from "@/lib/domain/transaction-types";
import { Card } from "@/components/ui/Card/Card";
import { Badge } from "@/components/ui/Badge/Badge";
import styles from "./FinancialMetricCard.module.scss";

type FinancialMetricCardProps = {
  kind: TransactionKind;
  amountDisplay: string;
  icon: ReactNode;
  subtext?: string;
  isSample?: boolean;
  compact?: boolean;
  label?: string;
};

export function FinancialMetricCard({
  kind,
  amountDisplay,
  icon,
  subtext,
  isSample = false,
  compact = false,
  label: labelOverride,
}: FinancialMetricCardProps) {
  const label =
    labelOverride ??
    (compact ? TRANSACTION_KIND_LABELS_PLURAL[kind] : TRANSACTION_KIND_LABELS[kind]);

  return (
    <Card
      padding={compact ? "xs" : "md"}
      className={[
        styles.card,
        styles[kind],
        compact ? styles.compact : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className={styles.glow} aria-hidden />
      <div className={styles.inner}>
        <div className={styles.header}>
          <div className={styles.labelRow}>
            <span className={styles.icon} aria-hidden>
              {icon}
            </span>
            <span className={styles.label}>{label}</span>
          </div>
          {isSample ? <Badge tone="sample">נתוני הדגמה</Badge> : null}
        </div>
        <p className={styles.amount}>
          <span className="sr-only">{label}: </span>
          {amountDisplay}
        </p>
        {subtext ? <p className={styles.subtext}>{subtext}</p> : null}
      </div>
    </Card>
  );
}