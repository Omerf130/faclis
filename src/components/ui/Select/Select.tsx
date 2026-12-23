import type { SelectHTMLAttributes } from "react";
import styles from "./Select.module.scss";

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
};

export function Select({ label, id, className, children, ...rest }: SelectProps) {
  const selectId = id ?? (label ? `select-${label}` : undefined);

  return (
    <div className={styles.field}>
      {label ? (
        <label className={styles.label} htmlFor={selectId}>
          {label}
        </label>
      ) : null}
      <select
        id={selectId}
        className={[styles.select, className].filter(Boolean).join(" ")}
        {...rest}
      >
        {children}
      </select>
    </div>
  );
}