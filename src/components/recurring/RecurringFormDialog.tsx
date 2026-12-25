"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog/Dialog";
import { Input } from "@/components/ui/Input/Input";
import { Select } from "@/components/ui/Select/Select";
import { Button } from "@/components/ui/Button/Button";
import {
  TRANSACTION_KIND_LABELS,
  TRANSACTION_KIND_LABELS_PLURAL,
  type TransactionKind,
} from "@/lib/domain/transaction-types";
import { listActiveCategoriesForKind, type CategoryDTO } from "@/app/actions/categories";
import { createRecurringAction, updateRecurringAction } from "@/app/actions/recurring";
import { israelWeekday } from "@/lib/dates/israel-week";
import { parseIlsInputToAgorot } from "@/lib/money/parse-ils";
import { formatIlsFromAgorot } from "@/lib/domain/money";
import {
  RECURRING_FREQUENCIES,
  RECURRING_FREQUENCY_LABELS,
  WEEKDAY_LABELS_HE,
  describeScheduleHe,
  firstOccurrenceOnOrAfter,
  formatScheduledDateHe,
  validateRecurrenceRule,
  type RecurrenceRule,
  type RecurringFrequency,
  type RecurringRegistrationMode,
} from "@/lib/finance/recurring-core";
import type { RecurringConfigRow } from "@/lib/finance/recurring-service";
import txStyles from "@/components/transactions/TransactionFormDialog.module.scss";
import { DayOfMonthPicker } from "./DayOfMonthPicker";
import styles from "./RecurringView.module.scss";

const KINDS: TransactionKind[] = ["income", "expense", "savings", "investment"];

type Props = {
  open: boolean;
  initial: RecurringConfigRow | null;
  todayISO: string;
  onClose: () => void;
  onSaved: () => void;
};

export function RecurringFormDialog({ open, initial, todayISO, onClose, onSaved }: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);

  const [kind, setKind] = useState<TransactionKind>("expense");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState<RecurringFrequency>("monthly");
  const [weekday, setWeekday] = useState(0);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [startDateISO, setStartDateISO] = useState(todayISO);
  const [mode, setMode] = useState<RecurringRegistrationMode>("automatic");
  const [weeklyEnabled, setWeeklyEnabled] = useState(false);

  useEffect(() => {
    if (!open) return;
    // Reset form when the dialog opens for a given record.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional open reset
    setError(null);
    if (initial) {
      setKind(initial.kind);
      setDescription(initial.description);
      setCategoryId(initial.categoryId);
      setAmount(String(initial.amountAgorot / 100));
      setFrequency(initial.frequency);
      setWeekday(initial.weekday ?? israelWeekday(initial.startDateISO));
      setDayOfMonth(initial.dayOfMonth ?? Number(initial.startDateISO.slice(8, 10)));
      setStartDateISO(initial.startDateISO);
      setMode(initial.registrationMode);
      setWeeklyEnabled(initial.weeklyBudgetEnabled);
    } else {
      setKind("expense");
      setDescription("");
      setCategoryId("");
      setAmount("");
      setFrequency("monthly");
      setWeekday(israelWeekday(todayISO));
      setDayOfMonth(Number(todayISO.slice(8, 10)));
      setStartDateISO(todayISO);
      setMode("automatic");
      setWeeklyEnabled(false);
    }
  }, [open, initial, todayISO]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    listActiveCategoriesForKind(kind)
      .then((list) => {
        if (cancelled) return;
        setCategories(list);
        setCategoryId((prev) =>
          prev && list.some((c) => c.id === prev) ? prev : (list[0]?.id ?? ""),
        );
      })
      .catch(() => {
        if (!cancelled) setCategories([]);
      });
    return () => {
      cancelled = true;
    };
  }, [kind, open]);

  const rule: RecurrenceRule = {
    frequency,
    startDateISO,
    weekday: frequency === "weekly" ? weekday : null,
    dayOfMonth: frequency === "weekly" ? null : dayOfMonth,
  };
  const ruleValid = validateRecurrenceRule(rule).ok;

  const summary = useMemo(() => {
    if (!ruleValid) return null;
    const parsed = parseIlsInputToAgorot(amount);
    const from = initial && startDateISO < todayISO ? todayISO : startDateISO;
    return {
      amount: parsed.ok ? formatIlsFromAgorot(parsed.agorot) : null,
      schedule: describeScheduleHe(rule),
      first: formatScheduledDateHe(firstOccurrenceOnOrAfter(rule, from)),
    };
    // rule is derived from the listed fields
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ruleValid, amount, frequency, weekday, dayOfMonth, startDateISO, initial, todayISO]);

  const showWeekly = kind !== "income";

  const submit = () => {
    setError(null);
    const fd = new FormData();
    fd.set("kind", kind);
    fd.set("description", description);
    fd.set("categoryId", categoryId);
    fd.set("amount", amount);
    fd.set("frequency", frequency);
    if (frequency === "weekly") fd.set("weekday", String(weekday));
    else fd.set("dayOfMonth", String(dayOfMonth));
    fd.set("startDateISO", startDateISO);
    fd.set("registrationMode", mode);
    if (showWeekly && weeklyEnabled) fd.set("weeklyBudgetEnabled", "on");

    startTransition(async () => {
      const res = initial
        ? await updateRecurringAction(initial.id, fd)
        : await createRecurringAction(fd);
      if (!res.ok) {
        setError(res.errorHe);
        return;
      }
      onSaved();
    });
  };

  const footer = (
    <div className={txStyles.footerActions}>
      <Button variant="ghost" onClick={onClose} disabled={pending}>
        ביטול
      </Button>
      <Button variant="primary" onClick={submit} disabled={pending}>
        {pending ? "שומר…" : initial ? "שמירת שינויים" : "יצירת תנועה קבועה"}
      </Button>
    </div>
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={initial ? "עריכת תנועה קבועה" : "תנועה קבועה חדשה"}
      footer={footer}
    >
      {error ? (
        <p className={txStyles.error} role="alert">
          {error}
        </p>
      ) : null}

      {initial ? (
        <p className={styles.formNote}>
          השינויים יחולו על מופעים עתידיים בלבד. תנועות שכבר נרשמו לא ישתנו.
        </p>
      ) : null}

      <div className={txStyles.kindGrid} role="group" aria-label="סוג תנועה">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            className={[txStyles.kindBtn, txStyles[k], kind === k ? txStyles.kindActive : ""]
              .filter(Boolean)
              .join(" ")}
            onClick={() => {
              setKind(k);
              if (k === "income") setWeeklyEnabled(false);
            }}
            disabled={pending}
          >
            {TRANSACTION_KIND_LABELS_PLURAL[k]}
          </button>
        ))}
      </div>

      <Input
        label="שם התנועה"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="לדוגמה: שכירות"
        disabled={pending}
        required
      />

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
      />

      <Select
        label="תדירות"
        value={frequency}
        onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
        disabled={pending}
      >
        {RECURRING_FREQUENCIES.map((f) => (
          <option key={f} value={f}>
            {RECURRING_FREQUENCY_LABELS[f]}
          </option>
        ))}
      </Select>

      {frequency === "weekly" ? (
        <Select
          label="יום בשבוע"
          value={String(weekday)}
          onChange={(e) => setWeekday(Number(e.target.value))}
          disabled={pending}
        >
          {WEEKDAY_LABELS_HE.map((label, i) => (
            <option key={label} value={i}>
              יום {label}
            </option>
          ))}
        </Select>
      ) : (
        <>
          <DayOfMonthPicker
            label="יום בחודש"
            value={dayOfMonth}
            onChange={setDayOfMonth}
            disabled={pending}
            hint="בחודשים קצרים יותר, התנועה תירשם ביום האחרון בחודש."
          />
          {frequency !== "monthly" ? (
            <p className={styles.formNote}>
              {frequency === "yearly"
                ? "החודש נקבע לפי תאריך ההתחלה."
                : "כל חודשיים, החל מחודש תאריך ההתחלה."}
            </p>
          ) : null}
        </>
      )}

      <Input
        label="תאריך התחלה"
        type="date"
        value={startDateISO}
        onChange={(e) => setStartDateISO(e.target.value)}
        disabled={pending}
        required
        hint={
          initial
            ? undefined
            : "תאריך בעבר ירשום את המופעים שחלפו מאז (עד שנה אחורה)."
        }
      />

      <div className={styles.modeGroup} role="radiogroup" aria-label="אופן רישום">
        {(["automatic", "manual"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            className={[styles.modeBtn, mode === m ? styles.modeActive : ""]
              .filter(Boolean)
              .join(" ")}
            onClick={() => setMode(m)}
            disabled={pending}
          >
            {m === "automatic" ? "רישום אוטומטי" : "אישור ידני"}
          </button>
        ))}
      </div>
      <p className={styles.formNote}>
        {mode === "automatic"
          ? "במועד כל מופע תירשם תנועה רגילה בתאריך המתוזמן."
          : "במועד כל מופע הוא יופיע לאישור. עד לאישור הוא לא ישפיע על הסיכומים והתקציבים."}
      </p>

      {showWeekly ? (
        <div className={txStyles.weeklyBlock}>
          <label className={txStyles.weeklyCheck}>
            <input
              type="checkbox"
              checked={weeklyEnabled}
              disabled={pending}
              onChange={(e) => setWeeklyEnabled(e.target.checked)}
            />
            כלול בתקציב השבועי
          </label>
          <p className={txStyles.weeklyHint}>
            כל מופע ישויך לשבוע שבו חל התאריך המתוזמן שלו.
          </p>
        </div>
      ) : null}

      {summary ? (
        <div className={styles.summary} aria-live="polite">
          <strong>סיכום:</strong> {TRANSACTION_KIND_LABELS[kind]}
          {summary.amount ? ` של ${summary.amount}` : ""}, {summary.schedule}.{" "}
          {initial ? "המופע הבא" : "המופע הראשון"}: {summary.first}.
        </div>
      ) : null}
    </Dialog>
  );
}