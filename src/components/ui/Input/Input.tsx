import { useId, type InputHTMLAttributes } from "react";
import styles from "./Input.module.scss";

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  hint?: string;
};

export function Input({ label, hint, id, className, readOnly, ...rest }: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <div className={styles.field}>
      {label ? (
        <label className={styles.label} htmlFor={inputId}>
          {label}
        </label>
      ) : null}
      <input
        id={inputId}
        readOnly={readOnly}
        className={[
          styles.input,
          readOnly ? styles.readOnly : "",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        {...rest}
      />
      {hint ? <span className={styles.hint}>{hint}</span> : null}
    </div>
  );
}