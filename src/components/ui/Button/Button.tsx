"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import styles from "./Button.module.scss";

type ButtonVariant = "primary" | "secondary" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  unavailable?: boolean;
  children: ReactNode;
};

export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  unavailable = false,
  className,
  disabled,
  children,
  title,
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || unavailable;

  return (
    <button
      type="button"
      className={[
        styles.button,
        styles[variant],
        styles[size],
        fullWidth ? styles.fullWidth : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      disabled={isDisabled}
      data-disabled={unavailable ? "true" : undefined}
      title={
        unavailable
          ? title ?? "פעולה זו תהיה זמינה בגרסה הבאה"
          : title
      }
      aria-disabled={unavailable ? true : undefined}
      {...rest}
    >
      {children}
    </button>
  );
}