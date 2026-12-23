import type { ReactNode } from "react";
import { Typography } from "@/components/ui/Typography/Typography";
import styles from "./PageHeading.module.scss";

type PageHeadingProps = {
  title: string;
  description?: string;
  actions?: ReactNode;
};

export function PageHeading({ title, description, actions }: PageHeadingProps) {
  return (
    <header className={styles.heading}>
      <div className={styles.row}>
        <Typography variant="h1" as="h2">
          {title}
        </Typography>
        {actions}
      </div>
      {description ? (
        <Typography variant="muted">{description}</Typography>
      ) : null}
    </header>
  );
}