import { connectDatabase } from "@/lib/db/connect";
import { UserModel } from "@/lib/db/models/User";
import { redirect } from "next/navigation";
import {
  getServerSession,
  requireServerSession,
  type SessionPayload,
} from "@/lib/auth/session";
import {
  resolveThemePreference,
  type ThemePreference,
} from "@/lib/user/theme";

export type CurrentUserProfile = {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  householdId: string;
  sessionVersion: number;
  themePreference: ThemePreference;
};

export async function loadUserForSession(
  session: SessionPayload,
): Promise<CurrentUserProfile | null> {
  await connectDatabase();
  const user = await UserModel.findById(session.userId).lean();
  if (!user) return null;
  if (String(user.householdId) !== session.householdId) return null;
  if ((user.sessionVersion ?? 0) !== session.sessionVersion) return null;

  return {
    id: String(user._id),
    username: user.username,
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    householdId: String(user.householdId),
    sessionVersion: user.sessionVersion ?? 0,
    themePreference: resolveThemePreference(user.themePreference),
  };
}

export async function requireCurrentUser(): Promise<CurrentUserProfile> {
  const session = await requireServerSession();
  const user = await loadUserForSession(session);
  if (!user) redirect("/login");
  return user satisfies CurrentUserProfile;
}

export async function getOptionalCurrentUser(): Promise<CurrentUserProfile | null> {
  const session = await getServerSession();
  if (!session) return null;
  return loadUserForSession(session);
}