"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import styles from "./DayOfMonthPicker.module.scss";

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

export function DayOfMonthPicker({
  label,
  value,
  onChange,
  disabled,
  hint,
}: {
  label: string;
  value: number;
  onChange: (day: number) => void;
  disabled?: boolean;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const [focusDay, setFocusDay] = useState(value);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dayRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const labelId = useId();
  const listId = useId();
  const hintId = useId();

  useEffect(() => {
    if (open) dayRefs.current[focusDay - 1]?.focus();
  }, [open, focusDay]);

  const openPicker = () => {
    setFocusDay(value);
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const select = (day: number) => {
    onChange(day);
    close();
  };

  const onGridKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // The grid is laid out right-to-left: ArrowLeft moves to the next day.
    const moves: Record<string, number> = {
      ArrowLeft: 1,
      ArrowRight: -1,
      ArrowDown: 7,
      ArrowUp: -7,
    };
    if (e.key in moves) {
      e.preventDefault();
      setFocusDay((d) => Math.min(31, Math.max(1, d + moves[e.key])));
    } else if (e.key === "Home") {
      e.preventDefault();
      setFocusDay(1);
    } else if (e.key === "End") {
      e.preventDefault();
      setFocusDay(31);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div className={styles.field}>
      <span id={labelId} className={styles.label}>
        {label}
      </span>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-labelledby={labelId}
        aria-describedby={hint ? hintId : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openPicker())}
      >
        <span className={styles.value}>{value}</span>
        <ChevronDown
          size={16}
          aria-hidden
          className={[styles.chevron, open ? styles.chevronOpen : ""].join(" ")}
        />
      </button>

      {open ? (
        <div
          id={listId}
          role="listbox"
          aria-labelledby={labelId}
          className={styles.grid}
          onKeyDown={onGridKeyDown}
        >
          {DAYS.map((day) => (
            <button
              key={day}
              ref={(el) => {
                dayRefs.current[day - 1] = el;
              }}
              type="button"
              role="option"
              aria-selected={day === value}
              tabIndex={day === focusDay ? 0 : -1}
              className={[styles.day, day === value ? styles.daySelected : ""]
                .filter(Boolean)
                .join(" ")}
              onClick={() => select(day)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  select(day);
                }
              }}
            >
              {day}
            </button>
          ))}
        </div>
      ) : null}

      {hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}