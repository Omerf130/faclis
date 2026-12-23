"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PageHeading } from "@/components/ui/PageHeading/PageHeading";
import { Input } from "@/components/ui/Input/Input";
import { Select } from "@/components/ui/Select/Select";
import { Button } from "@/components/ui/Button/Button";
import { EmptyState } from "@/components/ui/EmptyState/EmptyState";
import { TransactionKindPill } from "@/components/dashboard/TransactionKindPill";
import { Dialog } from "@/components/ui/Dialog/Dialog";
import { useTransactionDialog } from "@/components/transactions/TransactionDialogProvider";
import { deleteTransactionAction, type TransactionRow } from "@/app/actions/transactions";
import { formatSignedAgorot } from "@/lib/finance/aggregations";
import { formatIlsFromAgorot } from "@/lib/domain/money";
import type { Agorot } from "@/lib/domain/money";
import { TRANSACTION_KIND_COLORS } from "@/lib/domain/transaction-types";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import { computeMonthlyTotals } from "@/lib/finance/aggregations";
import type { LedgerTransaction } from "@/lib/domain/ledger-transaction";
import styles from "./TransactionsView.module.scss";

type Props = {
  monthKey: string;
  monthLabel: string;
  initialRows: TransactionRow[];
};

export function TransactionsView({ monthKey, monthLabel, initialRows }: Props) {
  const { openCreate, openEdit } = useTransactionDialog();
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"" | TransactionKind>("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<TransactionRow | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of initialRows) map.set(r.categoryId, r.categoryNameHe);
    return [...map.entries()].map(([id, nameHe]) => ({ id, nameHe }));
  }, [initialRows]);

  const filtered = useMemo(() => {
    return initialRows.filter((r) => {
      if (kindFilter && r.kind !== kindFilter) return false;
      if (categoryFilter && r.categoryId !== categoryFilter) return false;
      if (search.trim()) {
        if (!r.description.toLowerCase().includes(search.trim().toLowerCase())) {
          return false;
        }
      }
      return true;
    });
  }, [initialRows, search, kindFilter, categoryFilter]);

  const ledger: LedgerTransaction[] = initialRows.map((r) => ({
    kind: r.kind,
    amountAgorot: r.amountAgorot as Agorot,
    effectiveDateISO: r.effectiveDateISO,
    categoryId: r.categoryId,
  }));
  const totals = computeMonthlyTotals(ledger, monthKey);

  const confirmDelete = () => {
    if (!deleteTarget) return;
    startTransition(async () => {
      await deleteTransactionAction(deleteTarget.id);
      setDeleteTarget(null);
      router.refresh();
    });
  };

  return (
    <div className={styles.page}>
      <PageHeading
        title="תנועות"
        description={`חודש דיווח: ${monthLabel}`}
        actions={
          <Button variant="primary" size="sm" onClick={() => openCreate()}>
            תנועה חדשה
          </Button>
        }
      />

      <div className={styles.summary}>
        <span>הכנסות {formatIlsFromAgorot(totals.income)}</span>
        <span>הוצאות {formatIlsFromAgorot(totals.expense)}</span>
        <span>חסכונות {formatIlsFromAgorot(totals.savings)}</span>
        <span>השקעות {formatIlsFromAgorot(totals.investment)}</span>
      </div>

      <div className={styles.filters}>
        <Input
          label="חיפוש"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="לפי תיאור"
        />
        <Select
          label="סוג"
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as TransactionKind | "")}
        >
          <option value="">הכל</option>
          <option value="income">הכנסות</option>
          <option value="expense">הוצאות</option>
          <option value="savings">חסכונות</option>
          <option value="investment">השקעות</option>
        </Select>
        <Select
          label="קטגוריה"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="">הכל</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nameHe}
            </option>
          ))}
        </Select>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setSearch("");
            setKindFilter("");
            setCategoryFilter("");
          }}
        >
          ניקוי מסננים
        </Button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="אין תנועות להצגה"
          description="נסו לשנות מסננים או להוסיף תנועה חדשה לחודש זה."
          action={
            <Button variant="primary" onClick={() => openCreate()}>
              תנועה חדשה
            </Button>
          }
        />
      ) : (
        <>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>תאריך</th>
                <th>תיאור</th>
                <th>קטגוריה</th>
                <th>סוג</th>
                <th>סכום</th>
                <th aria-label="פעולות" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.id}>
                  <td>{row.effectiveDateISO}</td>
                  <td>{row.description}</td>
                  <td>{row.categoryNameHe}</td>
                  <td>
                    <TransactionKindPill kind={row.kind} />
                  </td>
                  <td
                    style={{ color: TRANSACTION_KIND_COLORS[row.kind] }}
                    className={styles.amount}
                  >
                    {formatSignedAgorot(row.amountAgorot as Agorot, row.kind)}
                  </td>
                  <td className={styles.actions}>
                    <Button variant="ghost" size="sm" onClick={() => openEdit(row)}>
                      עריכה
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(row)}
                    >
                      מחיקה
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className={styles.mobileList}>
            {filtered.map((row) => (
              <li key={row.id} className={styles.mobileItem}>
                <div className={styles.mobileTop}>
                  <strong>{row.description}</strong>
                  <span
                    className={styles.amount}
                    style={{ color: TRANSACTION_KIND_COLORS[row.kind] }}
                  >
                    {formatSignedAgorot(row.amountAgorot as Agorot, row.kind)}
                  </span>
                </div>
                <div className={styles.mobileMeta}>
                  <span>{row.effectiveDateISO}</span>
                  <TransactionKindPill kind={row.kind} />
                </div>
                <div className={styles.mobileActions}>
                  <Button variant="ghost" size="sm" onClick={() => openEdit(row)}>
                    עריכה
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(row)}>
                    מחיקה
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <Dialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="מחיקת תנועה"
        footer={
          <div className={styles.dialogFooter}>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)} disabled={pending}>
              ביטול
            </Button>
            <Button variant="primary" onClick={confirmDelete} disabled={pending}>
              {pending ? "מוחק…" : "מחק"}
            </Button>
          </div>
        }
      >
        <p>למחוק את התנועה &quot;{deleteTarget?.description}&quot;?</p>
      </Dialog>
    </div>
  );
}