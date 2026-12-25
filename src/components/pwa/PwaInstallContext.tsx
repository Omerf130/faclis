"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { PWA_INSTALL_DISMISS_KEY, PWA_SW_URL } from "@/lib/pwa/constants";
import { isIosDevice, isMobileViewport, isStandaloneDisplay } from "@/lib/pwa/platform";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export type PwaInstallContextValue = {
  ready: boolean;
  standalone: boolean;
  isIos: boolean;
  canPrompt: boolean;
  installed: boolean;
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
  dismissDashboardSuggestion: () => void;
  showDashboardSuggestion: boolean;
  updateAvailable: boolean;
  applyUpdate: () => void;
};

const PwaInstallContext = createContext<PwaInstallContextValue | null>(null);

const DISMISS_CHANGE_EVENT = "faclis-pwa-dismiss-change";

function readDismissed(): boolean {
  try {
    return localStorage.getItem(PWA_INSTALL_DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function subscribeDismiss(onStoreChange: () => void) {
  const notify = () => onStoreChange();
  window.addEventListener(DISMISS_CHANGE_EVENT, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(DISMISS_CHANGE_EVENT, notify);
    window.removeEventListener("storage", notify);
  };
}

function subscribeViewport(onStoreChange: () => void) {
  window.addEventListener("resize", onStoreChange);
  return () => window.removeEventListener("resize", onStoreChange);
}

function useClientMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

export function PwaInstallProvider({ children }: { children: ReactNode }) {
  const ready = useClientMounted();
  const standalone = useSyncExternalStore(
    () => () => {},
    isStandaloneDisplay,
    () => false,
  );
  const isIos = useSyncExternalStore(
    () => () => {},
    isIosDevice,
    () => false,
  );
  const mobile = useSyncExternalStore(subscribeViewport, isMobileViewport, () => false);
  const dismissed = useSyncExternalStore(subscribeDismiss, readDismissed, () => true);

  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    document.documentElement.dataset.standalone = standalone ? "true" : "false";
  }, [standalone]);

  useEffect(() => {
    const onBip = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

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
              setUpdateAvailable(true);
            }
          });
        };
        watch(registration.installing);
        watch(registration.waiting);
        registration.addEventListener("updatefound", () => watch(registration.installing));
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (deferred) {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
      setDeferred(null);
      return choice.outcome;
    }
    return "unavailable";
  }, [deferred]);

  const dismissDashboardSuggestion = useCallback(() => {
    try {
      localStorage.setItem(PWA_INSTALL_DISMISS_KEY, "1");
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event(DISMISS_CHANGE_EVENT));
  }, []);

  const applyUpdate = useCallback(() => {
    waitingWorker?.postMessage({ type: "SKIP_WAITING" });
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      () => {
        window.location.reload();
      },
      { once: true },
    );
  }, [waitingWorker]);

  const canPrompt = Boolean(deferred) || (isIos && !standalone);
  const showDashboardSuggestion = ready && !standalone && !installed && !dismissed && mobile;

  const value = useMemo(
    () => ({
      ready,
      standalone,
      isIos,
      canPrompt,
      installed,
      promptInstall,
      dismissDashboardSuggestion,
      showDashboardSuggestion,
      updateAvailable,
      applyUpdate,
    }),
    [
      ready,
      standalone,
      isIos,
      canPrompt,
      installed,
      promptInstall,
      dismissDashboardSuggestion,
      showDashboardSuggestion,
      updateAvailable,
      applyUpdate,
    ],
  );

  return <PwaInstallContext.Provider value={value}>{children}</PwaInstallContext.Provider>;
}

export function usePwaInstall(): PwaInstallContextValue {
  const ctx = useContext(PwaInstallContext);
  if (!ctx) throw new Error("usePwaInstall must be used within PwaInstallProvider");
  return ctx;
}

export function useOptionalPwaInstall(): PwaInstallContextValue | null {
  return useContext(PwaInstallContext);
}