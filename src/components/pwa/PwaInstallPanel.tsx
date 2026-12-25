"use client";

import { useState } from "react";
import Image from "next/image";
import { Share } from "lucide-react";
import { Button } from "@/components/ui/Button/Button";
import { PWA_ICON_DIR } from "@/lib/pwa/constants";
import { usePwaInstall } from "@/components/pwa/PwaInstallContext";
import styles from "./pwa.module.scss";

type Props = {
  buttonLabel: string;
  compact?: boolean;
};

export function PwaInstallPanel({ buttonLabel, compact }: Props) {
  const { ready, standalone, isIos, canPrompt, installed, promptInstall } = usePwaInstall();
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  if (!ready || standalone || installed) return null;

  async function onInstall() {
    if (isIos) {
      setShowIosHelp((v) => !v);
      return;
    }
    const outcome = await promptInstall();
    if (outcome === "accepted") setStatus("ההתקנה הושלמה — ניתן לפתוח את Faclis ממסך הבית.");
    else if (outcome === "dismissed") setStatus("ההתקנה בוטלה. אפשר לנסות שוב בכל עת מההגדרות.");
    else setStatus("פתחו את תפריט הדפדפן ובחרו «התקנת אפליקציה» או «הוספה למסך הבית».");
  }

  return (
    <div className={styles.panel} data-compact={compact || undefined}>
      {!compact && (
        <Image
          src={`${PWA_ICON_DIR}/icon-192.png`}
          alt=""
          width={56}
          height={56}
          className={styles.icon}
          priority
        />
      )}
      {canPrompt || isIos ? (
        <Button type="button" variant="primary" size={compact ? "sm" : undefined} onClick={() => void onInstall()}>
          {buttonLabel}
        </Button>
      ) : (
        <p className={styles.hint}>
          לפתיחת תפריט ההתקנה: ב-Chrome/Edge לחצו על ⋮ ובחרו «התקנת Faclis» או «הוספה למסך הבית».
        </p>
      )}
      {showIosHelp && (
        <p className={styles.iosHelp}>
          <Share size={15} aria-hidden />
          ב-Safari: לחצו על «שיתוף» ובחרו «הוספה למסך הבית». ב-iOS אין חלון התקנה אוטומטי.
        </p>
      )}
      {status ? <p className={styles.status} role="status">{status}</p> : null}
    </div>
  );
}