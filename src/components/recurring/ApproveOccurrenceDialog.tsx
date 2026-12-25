"use client";

import { useEffect, useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog/Dialog";
import { Input } from "@/components/ui/Input/Input";
import { Select } from "@/components/ui/Select/Select";
import { Button } from "@/components/ui/Button/Button";
import { TRANSACTION_KIND_LABELS } from "@/lib/domain/transaction-types";
import { listActiveCategoriesForKind, type CategoryDTO } from "@/app/actions/categories";
import { approveOccurrenceAction } from "@/app/actions/recurring";
import { formatScheduledDateHe } from "@/lib/finance/recurring-core";
import type { PendingOccurrenceRow } from "@/lib/finance/recurring-service";
import txStyles from "@/components/transactions/TransactionFormDialog.module.scss";
import styles from "./RecurringView.module.scss";

export function ApproveOccurrenceDialog({
  occurrence,
  onClose,
  onApproved,
}: {
  occurrence: PendingOccurrenceRow | null;
  onClose: () => void;
  onApproved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [categories, setCategories] = useState<CategoryDTO[]>([]);

  useEffect(() => {
    if (!occurrence) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional open reset
    setError(null);
    setAmount(String(occurrence.amountAgorot / 100));
    setCategoryId(occurrence.categoryId);
    let cancelled = false;
    listActiveCategoriesForKind(occurrence.kind)
      .then((list) => {
        if (cancelled) return;
        setCategories(list);
        setCategoryId((prev) =>
          list.some((c) => c.id === prev) ? prev : (list[0]?.id ?? ""),
        );
      })
      .catch(() => {
        if (!cancelled) setCategories([]);
      });
    return () => {
      cancelled = true;
    };
  }, [occurrence]);

  if (!occurrence) return null;

  const submit = () => {
    setError(null);
    const fd = new FormData();
    fd.set("amount", amount);
    fd.set("categoryId", categoryId);
    startTransition(async () => {
      const res = await approveOccurrenceAction(occurrence.id, fd);
      if (!res.ok) {
        setError(res.errorHe);
        return;
      }
      onApproved();
    });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="אישור תנועה קבועה"
      footer={
        <div className={txStyles.footerActions}>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            ביטול
          </Button>
          <Button variant="primary" onClick={submit} disabled={pending}>
            {pending ? "רושם…" : "אישור ורישום"}
          </Button>
        </div>
      }
    >
      {error ? (
        <p className={txStyles.error} role="alert">
          {error}
        </p>
      ) : null}
      <p className={styles.dialogText}>
        <strong>{occurrence.description}</strong> ·{" "}
        {TRANSACTION_KIND_LABELS[occurrence.kind]} · מתוזמן ל-
        {formatScheduledDateHe(occurrence.scheduledDateISO)}
      </p>
      <Select
        label="קטגוריה"
        value={categoryId}
        onChange={(e) => setCategoryId(e.target.value)}
        disabled={pending || categories.length === 0}
      >
        {categories.length === 0 ? (
          <option value="">אין קטגוריות פעילות</option>
        ) : (
          categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nameHe}
            </option>
          ))
        )}
      </Select>
      <Input
        label="סכום (₪)"
        inputMode="decimal"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        disabled={pending}
        required
        hint="שינוי הסכום חל על מופע זה בלבד ואינו משנה את התנועה הקבועה."
      />
      <p className={styles.formNote}>
        האישור ירשום תנועה אחת בתאריך המתוזמן, והיא תיכלל בסיכומים ובתקציבים של
        אותו חודש.
      </p>
    </Dialog>
  );
}