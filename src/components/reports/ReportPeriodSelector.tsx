"use client";

import { useState, useTransition, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button/Button";
import {
  REPORT_FROM_PARAM,
  REPORT_PERIOD_LABELS,
  REPORT_PERIOD_PARAM,
  REPORT_TO_PARAM,
  validateCustomRange,
  type ReportPeriodKind,
} from "@/lib/reports/report-period";
import styles from "./ReportsView.module.scss";

const KINDS: ReportPeriodKind[] = ["month", "quarter", "half", "year", "custom"];

type Props = {
  kind: ReportPeriodKind;
  /** Prefill for the custom form (active custom dates or the current range). */
  customFrom: string;
  customTo: string;
  rangeLabel: string | null;
  comparisonLabel: string | null;
  errorHe: string | null;
};

export function ReportPeriodSelector({
  kind,
  customFrom,
  customTo,
  rangeLabel,
  comparisonLabel,
  errorHe,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [showCustom, setShowCustom] = useState(kind === "custom");
  const [from, setFrom] = useState(customFrom);
  const [to, setTo] = useState(customTo);
  const [formError, setFormError] = useState<string | null>(null);

  function navigate(update: (p: URLSearchParams) => void) {
    const params = new URLSearchParams(searchParams.toString());
    update(params);
    startTransition(() => {
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    });
  }

  function selectPreset(next: ReportPeriodKind) {
    if (next === "custom") {
      setShowCustom(true);
      return;
    }
    setShowCustom(false);
    setFormError(null);
    navigate((p) => {
      p.set(REPORT_PERIOD_PARAM, next);
      p.delete(REPORT_FROM_PARAM);
      p.delete(REPORT_TO_PARAM);
    });
  }

  function applyCustom(event: FormEvent) {
    event.preventDefault();
    const res = validateCustomRange(from, to);
    if (!res.ok) {
      setFormError(res.errorHe);
      return;
    }
    setFormError(null);
    navigate((p) => {
      p.set(REPORT_PERIOD_PARAM, "custom");
      p.set(REPORT_FROM_PARAM, from);
      p.set(REPORT_TO_PARAM, to);
    });
  }

  const activeKind = showCustom ? "custom" : kind;
  const shownError = formError ?? errorHe;

  return (
    <section className={styles.periodBar} aria-label="תקופת הדוח" aria-busy={pending}>
      <div className={styles.periodOptions} role="group" aria-label="בחירת תקופה">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            className={styles.periodOption}
            aria-pressed={activeKind === k}
            onClick={() => selectPreset(k)}
          >
            {REPORT_PERIOD_LABELS[k]}
          </button>
        ))}
      </div>

      {showCustom ? (
        <form className={styles.customForm} onSubmit={applyCustom} noValidate>
          <label className={styles.dateField}>
            <span>מתאריך</span>
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => setFrom(e.target.value)}
              required
            />
          </label>
          <label className={styles.dateField}>
            <span>עד תאריך</span>
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => setTo(e.target.value)}
              required
            />
          </label>
          <Button type="submit" variant="secondary" size="sm" disabled={pending}>
            החלת טווח
          </Button>
        </form>
      ) : null}

      {shownError ? (
        <p className={styles.periodError} role="alert">
          {shownError}
        </p>
      ) : null}

      {rangeLabel ? (
        <dl className={styles.rangeInfo}>
          <div>
            <dt>טווח הדוח</dt>
            <dd>{rangeLabel}</dd>
          </div>
          {comparisonLabel ? (
            <div>
              <dt>השוואה לתקופה</dt>
              <dd>{comparisonLabel}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {pending ? (
        <span className="sr-only" role="status">
          טוען את הדוח…
        </span>
      ) : null}
    </section>
  );
}