import mongoose from "mongoose";
import { connectDatabase } from "@/lib/db/connect";
import { UserModel } from "@/lib/db/models/User";
import type { SessionPayload } from "@/lib/auth/session";
import { parseThemePreference, type ThemePreference } from "@/lib/user/theme";

export type ThemeUpdateResult =
  | { ok: true; theme: ThemePreference }
  | { ok: false; errorHe: string };

/**
 * Updates only the session user's theme. The filter repeats the session's
 * household and sessionVersion so a stale or foreign session cannot write.
 */
export async function updateUserThemePreference(
  session: Pick<SessionPayload, "userId" | "householdId" | "sessionVersion">,
  rawTheme: unknown,
): Promise<ThemeUpdateResult> {
  const theme = parseThemePreference(rawTheme);
  if (!theme) return { ok: false, errorHe: "ערכת נושא לא תקינה" };
  if (
    !mongoose.isValidObjectId(session.userId) ||
    !mongoose.isValidObjectId(session.householdId)
  ) {
    return { ok: false, errorHe: "נדרשת התחברות" };
  }
  await connectDatabase();
  const res = await UserModel.updateOne(
    {
      _id: new mongoose.Types.ObjectId(session.userId),
      householdId: new mongoose.Types.ObjectId(session.householdId),
      sessionVersion: session.sessionVersion,
    },
    { $set: { themePreference: theme } },
  );
  if (res.matchedCount !== 1) return { ok: false, errorHe: "נדרשת התחברות" };
  return { ok: true, theme };
}