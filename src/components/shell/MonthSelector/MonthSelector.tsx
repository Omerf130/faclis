"use client";

import { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { Button } from "@/components/ui/Button/Button";
import {
  formatReportingMonthLabel,
  reportingMonthToKey,
  shiftReportingMonth,
  type ReportingMonth,
} from "@/lib/dates/reporting-month";
import { useReportingMonth } from "@/components/providers/ReportingMonthProvider";
import styles from "./MonthSelector.module.scss";

const RANGE_MONTHS = 24;

function buildMonthOptions(anchor: ReportingMonth) {
  const options: { key: string; label: string; value: ReportingMonth }[] = [];
  const start = shiftReportingMonth(anchor, -RANGE_MONTHS);
  for (let i = 0; i <= RANGE_MONTHS * 2; i++) {
    const value = shiftReportingMonth(start, i);
    options.push({
      key: reportingMonthToKey(value),
      label: formatReportingMonthLabel(value),
      value,
    });
  }
  return options;
}

type MonthSelectorProps = {
  layout?: "inline" | "mobileBar";
};

export function MonthSelector({ layout = "inline" }: MonthSelectorProps) {
  const { month, monthKey, setMonth, goToPreviousMonth, goToNextMonth } =
    useReportingMonth();

  const options = useMemo(() => buildMonthOptions(month), [month]);

  const label = formatReportingMonthLabel(month);
  const navSize = layout === "mobileBar" ? "md" : "sm";

  return (
    <nav
      className={styles.monthSelector}
      data-layout={layout === "mobileBar" ? "mobile-bar" : undefined}
      aria-label="בחירת חודש דיווח"
    >
      <IconButton
        label="חודש קודם"
        size={navSize}
        className={layout === "mobileBar" ? styles.touchNav : undefined}
        onClick={goToPreviousMonth}
        type="button"
      >
        <ChevronRight size={18} aria-hidden />
      </IconButton>

      <div className={styles.periodButton}>
        <label htmlFor="reporting-month-select" className="sr-only">
          חודש דיווח
        </label>
        <Button
          variant="secondary"
          size="sm"
          className={styles.periodButton}
          onClick={() => {
            const el = document.getElementById(
              "reporting-month-select",
            ) as HTMLSelectElement | null;
            el?.showPicker?.();
            el?.focus();
          }}
          aria-haspopup="listbox"
          type="button"
        >
          <span className={styles.periodLabel}>{label}</span>
        </Button>
        <select
          id="reporting-month-select"
          className={styles.hiddenSelect}
          value={monthKey}
          onChange={(event) => {
            const selected = options.find((o) => o.key === event.target.value);
            if (selected) setMonth(selected.value);
          }}
          aria-label="חודש דיווח"
        >
          {options.map((option) => (
            <option key={option.key} value={option.key}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <IconButton
        label="חודש הבא"
        size={navSize}
        className={layout === "mobileBar" ? styles.touchNav : undefined}
        onClick={goToNextMonth}
        type="button"
      >
        <ChevronLeft size={18} aria-hidden />
      </IconButton>
    </nav>
  );
}