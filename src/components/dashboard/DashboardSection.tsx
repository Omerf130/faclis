import type { ReactNode } from "react";
import { AppLink } from "@/components/shell/AppLink";
import { Card } from "@/components/ui/Card/Card";
import styles from "./DashboardSection.module.scss";

type Props = {
  title: string;
  subtitle?: string;
  href?: string;
  linkLabel?: string;
  children: ReactNode;
  className?: string;
};

export function DashboardSection({
  title,
  subtitle,
  href,
  linkLabel = "לכל הפריטים",
  children,
  className,
}: Props) {
  return (
    <Card padding="md" className={[styles.section, className].filter(Boolean).join(" ")}>
      <header className={styles.header}>
        <div>
          <h2 className={styles.title}>{title}</h2>
          {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
        </div>
        {href ? (
          <AppLink href={href} className={styles.link}>
            {linkLabel}
          </AppLink>
        ) : null}
      </header>
      {children}
    </Card>
  );
}