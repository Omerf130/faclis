"use client";

import { Button } from "@/components/ui/Button/Button";
import { usePwaInstall } from "@/components/pwa/PwaInstallContext";
import styles from "./pwa.module.scss";

export function PwaUpdateBanner() {
  const { updateAvailable, applyUpdate, standalone } = usePwaInstall();
  if (!updateAvailable) return null;

  return (
    <div className={styles.updateBanner} role="status" data-standalone={standalone || undefined}>
      <span>גרסה חדשה של Faclis זמינה.</span>
      <Button type="button" variant="secondary" size="sm" onClick={applyUpdate}>
        רענון
      </Button>
    </div>
  );
}