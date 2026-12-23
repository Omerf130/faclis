import type { InputHTMLAttributes } from "react";
import styles from "./Input.module.scss";

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  hint?: string;
};

export function Input({ label, hint, id, className, ...rest }: InputProps) {
  const inputId = id ?? (label ? `input-${label}` : undefined);

  return (
    <div className={styles.field}>
      {label ? (
        <label className={styles.label} htmlFor={inputId}>
          {label}
        </label>
      ) : null}
      <input
        id={inputId}
        className={[styles.input, className].filter(Boolean).join(" ")}
        {...rest}
      />
      {hint ? <span className={styles.hint}>{hint}</span> : null}
    </div>
  );
}