"use client";

import { Download } from "lucide-react";
import { Card } from "@/components/ui/Card/Card";
import { PwaInstallPanel } from "@/components/pwa/PwaInstallPanel";
import { useOptionalPwaInstall } from "@/components/pwa/PwaInstallContext";
import styles from "./pwa.module.scss";

export function SettingsInstallSection() {
  const pwa = useOptionalPwaInstall();
  if (!pwa?.ready || pwa.standalone || pwa.installed) return null;

  return (
    <Card padding="md" className={styles.settingsSection}>
      <h2 className={styles.settingsTitle}>
        <Download size={18} aria-hidden />
        התקנת האפליקציה
      </h2>
      <p className={styles.settingsDescription}>
        הוסיפו את Faclis למסך הבית לגישה מהירה ונוחה.
      </p>
      <PwaInstallPanel buttonLabel="התקנת Faclis" />
    </Card>
  );
}