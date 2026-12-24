"use client";

import { useEffect, useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog/Dialog";
import { Input } from "@/components/ui/Input/Input";
import { Select } from "@/components/ui/Select/Select";
import { Button } from "@/components/ui/Button/Button";
import {
  TRANSACTION_KIND_LABELS,
  TRANSACTION_KIND_LABELS_PLURAL,
} from "@/lib/domain/transaction-types";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import { useReportingMonth } from "@/components/providers/ReportingMonthProvider";
import { defaultEffectiveDateForMonth } from "@/lib/dates/effective-date";
import { reportingMonthLabelFromEffectiveDateISO } from "@/lib/dates/reporting-month";
import { listActiveCategoriesForKind } from "@/app/actions/categories";
import type { CategoryDTO } from "@/app/actions/categories";
import {
  createTransactionAction,
  updateTransactionAction,
  type TransactionRow,
} from "@/app/actions/transactions";
import { allocateRemainingToTransactionAction } from "@/app/actions/weekly-budget";
import type { OpenCreateOptions } from "@/components/transactions/TransactionDialogProvider";
import {
  israelCalendarDateISO,
  listWeekSundayOptions,
  weekSundayContaining,
} from "@/lib/dates/israel-week";
import { suggestWeekForEffectiveDate } from "@/lib/finance/weekly-allocation";
import { formatIlsFromAgorot } from "@/lib/domain/money";
import type { Agorot } from "@/lib/domain/money";
import styles from "./TransactionFormDialog.module.scss";

const KINDS: TransactionKind[] = [
  "income",
  "expense",
  "savings",
  "investment",
];

type Props = {
  open: boolean;
  mode: "create" | "edit";
  initial: TransactionRow | null;
  defaultKind: TransactionKind;
  createOptions: OpenCreateOptions | null;
  onClose: () => void;
  onSuccess: () => void;
};

export function TransactionFormDialog({
  open,
  mode,
  initial,
  defaultKind,
  createOptions,
  onClose,
  onSuccess,
}: Props) {
  const { monthKey } = useReportingMonth();
  const [kind, setKind] = useState<TransactionKind>(defaultKind);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [effectiveDateISO, setEffectiveDateISO] = useState("");
  const [notes, setNotes] = useState("");
  const [weeklyEnabled, setWeeklyEnabled] = useState(false);
  const [weeklyWeekSunday, setWeeklyWeekSunday] = useState("");

  const weekOptions = listWeekSundayOptions(
    weekSundayContaining(israelCalendarDateISO()),
    26,
  );

  const allocateFromWeek = createOptions?.allocateFromWeek ?? null;

  useEffect(() => {
    if (!open) return;
    const k = mode === "edit" && initial ? initial.kind : defaultKind;
    // Reset form when dialog opens for a given mode/record.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional open reset
    setKind(k);
    setError(null);
    if (mode === "edit" && initial) {
      setAmount(String(initial.amountAgorot / 100));
      setDescription(initial.description);
      setCategoryId(initial.categoryId);
      setEffectiveDateISO(initial.effectiveDateISO);
      setNotes(initial.notes ?? "");
      const wk = initial.weeklyBudgetWeekSunday;
      setWeeklyEnabled(Boolean(wk));
      setWeeklyWeekSunday(wk ?? "");
    } else {
      const eff =
        createOptions?.effectiveDateISO ??
        defaultEffectiveDateForMonth(monthKey);
      setAmount(
        allocateFromWeek
          ? String(allocateFromWeek.maxAgorot / 100)
          : "",
      );
      setDescription("");
      setCategoryId("");
      setEffectiveDateISO(eff);
      setNotes("");
      const weeklyOn =
        createOptions?.weeklyBudgetEnabled ??
        Boolean(allocateFromWeek ?? createOptions?.weeklyBudgetWeekSunday);
      setWeeklyEnabled(weeklyOn);
      const suggested =
        createOptions?.weeklyBudgetWeekSunday ??
        allocateFromWeek?.weekSundayISO ??
        suggestWeekForEffectiveDate(eff);
      setWeeklyWeekSunday(suggested);
    }
    // allocateFromWeek read from createOptions inside effect
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open-reset only
  }, [open, mode, initial, defaultKind, monthKey, createOptions]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    listActiveCategoriesForKind(kind)
      .then((list) => {
        if (!cancelled) {
          setCategories(list);
          setCategoryId((prev) => {
            if (prev && list.some((c) => c.id === prev)) return prev;
            return list[0]?.id ?? "";
          });
        }
      })
      .catch(() => {
        if (!cancelled) setCategories([]);
      });
    return () => {
      cancelled = true;
    };
  }, [kind, open]);

  const title =
    allocateFromWeek && mode === "create"
      ? "הקצאת יתרת תקציב שבועי"
      : mode === "edit"
        ? "עריכת תנועה"
        : "תנועה חדשה";

  const showWeekly = kind !== "income";

  const submit = () => {
    setError(null);
    const formData = new FormData();
    formData.set("kind", kind);
    formData.set("amount", amount);
    formData.set("description", description);
    formData.set("categoryId", categoryId);
    formData.set("effectiveDateISO", effectiveDateISO);
    if (notes.trim()) formData.set("notes", notes);
    if (showWeekly && weeklyEnabled) {
      formData.set("weeklyBudgetEnabled", "on");
      formData.set("weeklyBudgetWeekSunday", weeklyWeekSunday);
    }

    startTransition(async () => {
      let result;
      if (mode === "create" && allocateFromWeek) {
        const fd = new FormData();
        fd.set("weekSundayISO", allocateFromWeek.weekSundayISO);
        fd.set("kind", kind);
        fd.set("amount", amount);
        fd.set("description", description);
        fd.set("categoryId", categoryId);
        fd.set("effectiveDateISO", effectiveDateISO);
        if (createOptions?.allocateIdempotencyKey) {
          fd.set("idempotencyKey", createOptions.allocateIdempotencyKey);
        }
        result = await allocateRemainingToTransactionAction(fd);
      } else {
        result =
          mode === "edit" && initial
            ? await updateTransactionAction(initial.id, formData)
            : await createTransactionAction(formData);
      }
      if (!result.ok) {
        setError(result.errorHe);
        return;
      }
      onSuccess();
    });
  };

  const footer = (
    <div className={styles.footerActions}>
      <Button variant="ghost" onClick={onClose} disabled={pending}>
        ביטול
      </Button>
      <Button variant="primary" onClick={submit} disabled={pending}>
        {pending ? "שומר…" : "שמירה"}
      </Button>
    </div>
  );

  return (
    <Dialog open={open} onClose={onClose} title={title} footer={footer}>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <div className={styles.kindGrid} role="group" aria-label="סוג תנועה">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            className={[styles.kindBtn, styles[k], kind === k ? styles.kindActive : ""]
              .filter(Boolean)
              .join(" ")}
            onClick={() => {
              setKind(k);
              if (k === "income") {
                setWeeklyEnabled(false);
                setWeeklyWeekSunday("");
              }
            }}
            disabled={pending}
          >
            {TRANSACTION_KIND_LABELS_PLURAL[k]}
          </button>
        ))}
      </div>

      <Input
        label="סכום (₪)"
        name="amount"
        inputMode="decimal"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        disabled={pending}
        required
      />

      <Input
        label="תיאור"
        name="description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        disabled={pending}
        required
      />

      <Select
        label="קטגוריה"
        name="categoryId"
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
        label="תאריך אפקטיבי"
        name="effectiveDateISO"
        type="date"
        value={effectiveDateISO}
        onChange={(e) => {
          const v = e.target.value;
          setEffectiveDateISO(v);
          if (
            weeklyEnabled &&
            !allocateFromWeek &&
            mode === "create"
          ) {
            setWeeklyWeekSunday(suggestWeekForEffectiveDate(v));
          }
        }}
        disabled={pending}
        required
        hint={`חודש דיווח: ${
          effectiveDateISO
            ? reportingMonthLabelFromEffectiveDateISO(effectiveDateISO)
            : reportingMonthLabelFromEffectiveDateISO(
                `${monthKey}-15`,
              )
        }`}
      />

      {showWeekly ? (
        <div className={styles.weeklyBlock}>
          <label className={styles.weeklyCheck}>
            <input
              type="checkbox"
              checked={weeklyEnabled}
              disabled={pending || Boolean(allocateFromWeek)}
              onChange={(e) => {
                const on = e.target.checked;
                setWeeklyEnabled(on);
                if (on && !weeklyWeekSunday) {
                  setWeeklyWeekSunday(
                    suggestWeekForEffectiveDate(effectiveDateISO),
                  );
                }
              }}
            />
            כלול בתקציב השבועי
          </label>
          <p className={styles.weeklyHint}>
            שיוך לתקציב שבועי אינו משנה את חודש הדיווח — התנועה נספרת לפי
            התאריך האפקטיבי בדוח החודשי.
          </p>
          {weeklyEnabled ? (
            <Select
              label="שבוע תקציב"
              name="weeklyBudgetWeekSunday"
              value={weeklyWeekSunday}
              onChange={(e) => setWeeklyWeekSunday(e.target.value)}
              disabled={pending || Boolean(allocateFromWeek)}
            >
              {weekOptions.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </Select>
          ) : null}
        </div>
      ) : null}

      <Input
        label="הערות (אופציונלי)"
        name="notes"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        disabled={pending}
      />

      {mode === "edit" && initial ? (
        <p className={styles.srSummary}>
          <span className="sr-only">סכום נוכחי: </span>
          {TRANSACTION_KIND_LABELS[kind]}:{" "}
          {formatIlsFromAgorot(initial.amountAgorot as Agorot)}
        </p>
      ) : null}
    </Dialog>
  );
}