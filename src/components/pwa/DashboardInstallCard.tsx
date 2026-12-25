"use client";

import Image from "next/image";
import { X } from "lucide-react";
import { Card } from "@/components/ui/Card/Card";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { PWA_ICON_DIR } from "@/lib/pwa/constants";
import { PwaInstallPanel } from "@/components/pwa/PwaInstallPanel";
import { usePwaInstall } from "@/components/pwa/PwaInstallContext";
import styles from "./pwa.module.scss";

export function DashboardInstallCard() {
  const { showDashboardSuggestion, dismissDashboardSuggestion, ready } = usePwaInstall();

  return (
    <Card
      padding="sm"
      className={styles.dashboardCard}
      data-visible={showDashboardSuggestion || undefined}
      aria-hidden={!showDashboardSuggestion}
    >
      {ready && showDashboardSuggestion ? (
        <>
          <div className={styles.dashboardHead}>
            <Image
              src={`${PWA_ICON_DIR}/icon-192.png`}
              alt=""
              width={40}
              height={40}
              className={styles.dashboardIcon}
            />
            <div className={styles.dashboardText}>
              <p className={styles.dashboardTitle}>Faclis תמיד בהישג יד</p>
              <p className={styles.dashboardDescription}>
                הוסיפו את האפליקציה למסך הבית לגישה מהירה.
              </p>
            </div>
            <IconButton
              label="סגירת ההצעה"
              size="sm"
              onClick={dismissDashboardSuggestion}
            >
              <X size={16} aria-hidden />
            </IconButton>
          </div>
          <PwaInstallPanel buttonLabel="התקנה" compact />
        </>
      ) : null}
    </Card>
  );
}