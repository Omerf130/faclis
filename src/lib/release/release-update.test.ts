import { describe, expect, it } from "vitest";
import {
  compareReleaseIds,
  dismissTargetReleaseId,
  isNewerRelease,
  shouldOfferUpdate,
} from "@/lib/release/release-update";

describe("release-update", () => {
  it("compares semver-like release identifiers", () => {
    expect(compareReleaseIds("1.0.1", "1.0.0")).toBeGreaterThan(0);
    expect(compareReleaseIds("1.0.0", "1.0.0")).toBe(0);
    expect(isNewerRelease("1.1.0", "1.0.9")).toBe(true);
  });

  it("offers an update when the remote release is newer", () => {
    expect(
      shouldOfferUpdate({
        embeddedReleaseId: "1.0.0",
        remoteReleaseId: "1.0.1",
        hasWaitingServiceWorker: false,
        sessionDismissedReleaseId: null,
        uiDeferred: false,
        clientReady: true,
      }),
    ).toBe(true);
  });

  it("suppresses the offer after session dismissal for the same release", () => {
    expect(
      shouldOfferUpdate({
        embeddedReleaseId: "1.0.0",
        remoteReleaseId: "1.0.1",
        hasWaitingServiceWorker: false,
        sessionDismissedReleaseId: "1.0.1",
        uiDeferred: false,
        clientReady: true,
      }),
    ).toBe(false);
  });

  it("defers the offer while blocking UI is active", () => {
    expect(
      shouldOfferUpdate({
        embeddedReleaseId: "1.0.0",
        remoteReleaseId: "1.0.1",
        hasWaitingServiceWorker: true,
        sessionDismissedReleaseId: null,
        uiDeferred: true,
        clientReady: true,
      }),
    ).toBe(false);
  });

  it("does not offer updates when the client already matches the remote release", () => {
    expect(
      shouldOfferUpdate({
        embeddedReleaseId: "1.0.0",
        remoteReleaseId: "1.0.0",
        hasWaitingServiceWorker: false,
        sessionDismissedReleaseId: null,
        uiDeferred: false,
        clientReady: true,
      }),
    ).toBe(false);
  });

  it("chooses the dismiss target from remote metadata or waiting worker", () => {
    expect(dismissTargetReleaseId("1.0.2", false)).toBe("1.0.2");
    expect(dismissTargetReleaseId(null, true)).toBe("sw-waiting");
  });
});