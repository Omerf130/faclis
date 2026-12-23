import type { HTMLAttributes, ReactNode } from "react";
import styles from "./Badge.module.scss";

export type BadgeTone =
  | "neutral"
  | "income"
  | "expense"
  | "savings"
  | "investment"
  | "warning"
  | "sample";

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: BadgeTone;
  children: ReactNode;
};

export function Badge({
  tone = "neutral",
  className,
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={[styles.badge, styles[tone], className].filter(Boolean).join(" ")}
      {...rest}
    >
      {children}
    </span>
  );
}