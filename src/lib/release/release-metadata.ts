/**
 * Single authoritative application release metadata for Faclis.
 *
 * Publishing a new release:
 * 1. Bump `version`, `releaseId`, and update `releaseNotesHe` below.
 * 2. Deploy the application (Vercel).
 * 3. Bump `CACHE` in `public/sw.js` when precache or SW logic changes.
 *
 * `releaseId` must change on every user-facing deploy so clients can detect updates
 * without relying only on service worker byte comparison.
 */
export const RELEASE_METADATA = {
  version: "1.0.0",
  releaseId: "1.0.0",
  releaseNotesHe:
    "שיפרנו את חוויית השימוש ב-Faclis, עם ניווט נוח יותר, שיפורי תצוגה ונגישות.",
} as const;

export type ReleasePublic = {
  version: string;
  releaseId: string;
  releaseNotesHe: string;
};

export function clientReleaseSnapshot(): ReleasePublic {
  return {
    version: RELEASE_METADATA.version,
    releaseId: RELEASE_METADATA.releaseId,
    releaseNotesHe: RELEASE_METADATA.releaseNotesHe,
  };
}