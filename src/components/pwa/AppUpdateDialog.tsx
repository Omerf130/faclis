"use client";

import { Sparkles } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { Dialog } from "@/components/ui/Dialog/Dialog";
import { Button } from "@/components/ui/Button/Button";
import { useAppUpdate } from "@/components/pwa/AppUpdateContext";
import styles from "./pwa.module.scss";

export function AppUpdateDialog() {
  const {
    showUpdateDialog,
    dismissUpdateForSession,
    confirmUpdate,
    updatePhase,
    updateErrorHe,
    remoteRelease,
    embeddedRelease,
  } = useAppUpdate();
  const reduceMotion = useReducedMotion();
  const versionLabel = remoteRelease?.version ?? embeddedRelease.version;
  const description = remoteRelease?.releaseNotesHe ?? embeddedRelease.releaseNotesHe;
  const updating = updatePhase === "updating";

  return (
    <Dialog
      open={showUpdateDialog}
      onClose={() => {
        if (!updating) dismissUpdateForSession();
      }}
      title="גרסה חדשה זמינה!"
      footer={
        <div className={styles.updateFooter}>
          <Button
            type="button"
            variant="primary"
            fullWidth
            disabled={updating}
            autoFocus={showUpdateDialog}
            onClick={() => void confirmUpdate()}
          >
            {updating ? "מעדכנים…" : "עדכון לגרסה החדשה"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            fullWidth
            disabled={updating}
            onClick={dismissUpdateForSession}
          >
            אולי מאוחר יותר
          </Button>
        </div>
      }
    >
      <div
        className={styles.updateBody}
        data-reduced-motion={reduceMotion ? "true" : undefined}
      >
        <div className={styles.updateIcon} aria-hidden>
          <Sparkles size={22} />
        </div>
        <p className={styles.updateVersion}>Faclis {versionLabel}</p>
        <p className={styles.updateDescription}>{description}</p>
        {updateErrorHe ? (
          <p className={styles.updateError} role="alert">
            {updateErrorHe}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}