import type { HTMLAttributes, ReactNode } from "react";
import styles from "./Typography.module.scss";

type Variant = "h1" | "h2" | "h3" | "body" | "muted" | "caption";

const defaultElement: Record<Variant, "h1" | "h2" | "h3" | "p" | "span"> = {
  h1: "h1",
  h2: "h2",
  h3: "h3",
  body: "p",
  muted: "p",
  caption: "span",
};

type TypographyProps = HTMLAttributes<HTMLElement> & {
  variant?: Variant;
  as?: "h1" | "h2" | "h3" | "p" | "span";
  children: ReactNode;
};

export function Typography({
  variant = "body",
  as,
  className,
  children,
  ...rest
}: TypographyProps) {
  const Component = as ?? defaultElement[variant];
  return (
    <Component
      className={[styles[variant], className].filter(Boolean).join(" ")}
      {...rest}
    >
      {children}
    </Component>
  );
}