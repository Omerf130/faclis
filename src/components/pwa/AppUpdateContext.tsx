"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { clientReleaseSnapshot, type ReleasePublic } from "@/lib/release/release-metadata";
import {
  RELEASE_JSON_PATH,
  UPDATE_CHECK_MIN_INTERVAL_MS,
  clearSessionDismissedReleaseId,
  dismissTargetReleaseId,
  embeddedReleaseId,
  readSessionDismissedReleaseId,
  shouldOfferUpdate,
  writeSessionDismissedReleaseId,
} from "@/lib/release/release-update";
import { PWA_SW_URL } from "@/lib/pwa/constants";
import { useOptionalFinancialUiDeferral } from "@/components/transactions/TransactionDialogProvider";

export type UpdatePhase = "idle" | "updating";

type AppUpdateContextValue = {
  showUpdateDialog: boolean;
  updatePhase: UpdatePhase;
  updateErrorHe: string | null;
  embeddedRelease: ReleasePublic;
  remoteRelease: ReleasePublic | null;
  dismissUpdateForSession: () => void;
  confirmUpdate: () => Promise<void>;
};

const AppUpdateContext = createContext<AppUpdateContextValue | null>(null);

const UPDATE_DISMISS_EVENT = "faclis-update-dismiss-change";

function subscribeUpdateDismiss(onStoreChange: () => void) {
  const notify = () => onStoreChange();
  window.addEventListener(UPDATE_DISMISS_EVENT, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(UPDATE_DISMISS_EVENT, notify);
    window.removeEventListener("storage", notify);
  };
}

function useClientMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

async function fetchRemoteRelease(): Promise<ReleasePublic | null> {
  try {
    const res = await fetch(`${RELEASE_JSON_PATH}?_=${Date.now()}`, {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as ReleasePublic;
    if (
      typeof data.version !== "string" ||
      typeof data.releaseId !== "string" ||
      typeof data.releaseNotesHe !== "string"
    ) {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export function AppUpdateProvider({ children }: { children: ReactNode }) {
  const embeddedRelease = useMemo(() => clientReleaseSnapshot(), []);
  const uiDeferred = useOptionalFinancialUiDeferral();
  const ready = useClientMounted();
  const [remoteRelease, setRemoteRelease] = useState<ReleasePublic | null>(null);
  const sessionDismissedReleaseId = useSyncExternalStore(
    subscribeUpdateDismiss,
    readSessionDismissedReleaseId,
    () => null,
  );
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [updatePhase, setUpdatePhase] = useState<UpdatePhase>("idle");
  const [updateErrorHe, setUpdateErrorHe] = useState<string | null>(null);
  const lastCheckRef = useRef(0);
  const applyingRef = useRef(false);

  const checkRelease = useCallback(async () => {
    const remote = await fetchRemoteRelease();
    if (remote) setRemoteRelease(remote);
  }, []);

  const throttledCheck = useCallback(() => {
    const now = Date.now();
    if (now - lastCheckRef.current < UPDATE_CHECK_MIN_INTERVAL_MS) return;
    lastCheckRef.current = now;
    void checkRelease();
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.getRegistration().then((r) => r?.update());
    }
  }, [checkRelease]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      void fetchRemoteRelease().then((remote) => {
        if (!cancelled && remote) setRemoteRelease(remote);
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") throttledCheck();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [throttledCheck]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

    let cancelled = false;
    navigator.serviceWorker
      .register(PWA_SW_URL, { scope: "/", updateViaCache: "none" })
      .then((registration) => {
        if (cancelled) return;
        const watch = (worker: ServiceWorker | null) => {
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              setWaitingWorker(worker);
            }
          });
        };
        if (registration.waiting) setWaitingWorker(registration.waiting);
        watch(registration.installing);
        watch(registration.waiting);
        registration.addEventListener("updatefound", () => watch(registration.installing));
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const hasWaitingServiceWorker = Boolean(waitingWorker);

  const showUpdateDialog = shouldOfferUpdate({
    embeddedReleaseId: embeddedReleaseId(),
    remoteReleaseId: remoteRelease?.releaseId ?? null,
    hasWaitingServiceWorker,
    sessionDismissedReleaseId,
    uiDeferred,
    clientReady: ready,
  });

  const dismissUpdateForSession = useCallback(() => {
    const target = dismissTargetReleaseId(
      remoteRelease?.releaseId ?? null,
      hasWaitingServiceWorker,
    );
    writeSessionDismissedReleaseId(target);
    window.dispatchEvent(new Event(UPDATE_DISMISS_EVENT));
    setUpdateErrorHe(null);
  }, [hasWaitingServiceWorker, remoteRelease?.releaseId]);

  const confirmUpdate = useCallback(async () => {
    if (applyingRef.current) return;
    if (uiDeferred) {
      setUpdateErrorHe("סיימו את העריכה הפעילה ואז נסו שוב לעדכן.");
      return;
    }
    applyingRef.current = true;
    setUpdatePhase("updating");
    setUpdateErrorHe(null);

    const reloadOnce = () => {
      clearSessionDismissedReleaseId();
      window.location.reload();
    };

    try {
      if (waitingWorker) {
        await new Promise<void>((resolve, reject) => {
          const timeout = window.setTimeout(() => reject(new Error("timeout")), 12_000);
          navigator.serviceWorker.addEventListener(
            "controllerchange",
            () => {
              window.clearTimeout(timeout);
              reloadOnce();
              resolve();
            },
            { once: true },
          );
          waitingWorker.postMessage({ type: "SKIP_WAITING" });
        });
        return;
      }
      reloadOnce();
    } catch {
      applyingRef.current = false;
      setUpdatePhase("idle");
      setUpdateErrorHe("לא הצלחנו לעדכן. בדקו את החיבור לאינטרנט ונסו שוב.");
    }
  }, [uiDeferred, waitingWorker]);

  const value = useMemo(
    () => ({
      showUpdateDialog,
      updatePhase,
      updateErrorHe,
      embeddedRelease,
      remoteRelease,
      dismissUpdateForSession,
      confirmUpdate,
    }),
    [
      showUpdateDialog,
      updatePhase,
      updateErrorHe,
      embeddedRelease,
      remoteRelease,
      dismissUpdateForSession,
      confirmUpdate,
    ],
  );

  return <AppUpdateContext.Provider value={value}>{children}</AppUpdateContext.Provider>;
}

export function useAppUpdate(): AppUpdateContextValue {
  const ctx = useContext(AppUpdateContext);
  if (!ctx) throw new Error("useAppUpdate must be used within AppUpdateProvider");
  return ctx;
}