"use server";

import { getServerSession } from "@/lib/auth/session";
import {
  updateUserThemePreference,
  type ThemeUpdateResult,
} from "@/lib/user/theme-service";

/**
 * Must not set cookies: a cookie write in a Server Action makes Next.js
 * re-render the whole route. ThemeProvider writes the render-hint cookie
 * on the client instead.
 */
export async function setThemePreferenceAction(
  theme: string,
): Promise<ThemeUpdateResult> {
  const session = await getServerSession();
  if (!session) return { ok: false, errorHe: "נדרשת התחברות" };
  return updateUserThemePreference(session, theme);
}