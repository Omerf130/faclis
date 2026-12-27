import { RELEASE_METADATA } from "@/lib/release/release-metadata";

export const RELEASE_JSON_PATH = "/release.json";
export const UPDATE_SESSION_DISMISS_KEY = "faclis-update-session-dismiss";

export const UPDATE_CHECK_MIN_INTERVAL_MS = 60_000;

/** @returns positive when `live` is newer than `embedded` */
export function compareReleaseIds(live: string, embedded: string): number {
  if (live === embedded) return 0;
  const liveParts = live.split(".").map((p) => Number.parseInt(p, 10));
  const embeddedParts = embedded.split(".").map((p) => Number.parseInt(p, 10));
  if (
    liveParts.length === embeddedParts.length &&
    liveParts.every((n) => Number.isFinite(n)) &&
    embeddedParts.every((n) => Number.isFinite(n))
  ) {
    for (let i = 0; i < liveParts.length; i++) {
      const diff = liveParts[i] - embeddedParts[i];
      if (diff !== 0) return diff;
    }
    return 0;
  }
  return live > embedded ? 1 : live < embedded ? -1 : 0;
}

export function isNewerRelease(liveReleaseId: string, embeddedReleaseId: string): boolean {
  return compareReleaseIds(liveReleaseId, embeddedReleaseId) > 0;
}

export function embeddedReleaseId(): string {
  return RELEASE_METADATA.releaseId;
}

export function readSessionDismissedReleaseId(): string | null {
  try {
    return sessionStorage.getItem(UPDATE_SESSION_DISMISS_KEY);
  } catch {
    return null;
  }
}

export function writeSessionDismissedReleaseId(releaseId: string): void {
  try {
    sessionStorage.setItem(UPDATE_SESSION_DISMISS_KEY, releaseId);
  } catch {
    /* ignore */
  }
}

export function clearSessionDismissedReleaseId(): void {
  try {
    sessionStorage.removeItem(UPDATE_SESSION_DISMISS_KEY);
  } catch {
    /* ignore */
  }
}

export type UpdateOfferInput = {
  embeddedReleaseId: string;
  remoteReleaseId: string | null;
  hasWaitingServiceWorker: boolean;
  sessionDismissedReleaseId: string | null;
  uiDeferred: boolean;
  clientReady: boolean;
};

export function shouldOfferUpdate(input: UpdateOfferInput): boolean {
  if (!input.clientReady || input.uiDeferred) return false;
  const remoteNewer =
    input.remoteReleaseId !== null &&
    isNewerRelease(input.remoteReleaseId, input.embeddedReleaseId);
  const actionable = remoteNewer || input.hasWaitingServiceWorker;
  if (!actionable) return false;
  const dismissTarget = input.remoteReleaseId ?? "sw-waiting";
  if (input.sessionDismissedReleaseId === dismissTarget) return false;
  if (
    !remoteNewer &&
    input.hasWaitingServiceWorker &&
    input.sessionDismissedReleaseId === "sw-waiting"
  ) {
    return false;
  }
  return true;
}

export function dismissTargetReleaseId(
  remoteReleaseId: string | null,
  hasWaitingServiceWorker: boolean,
): string {
  if (remoteReleaseId && isNewerRelease(remoteReleaseId, embeddedReleaseId())) {
    return remoteReleaseId;
  }
  if (hasWaitingServiceWorker) return "sw-waiting";
  return remoteReleaseId ?? embeddedReleaseId();
}