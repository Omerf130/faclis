import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { ConfigError, getAuthSecretKey } from "@/lib/db/config";
import { connectDatabase } from "@/lib/db/connect";
import { UserModel } from "@/lib/db/models/User";

export const SESSION_COOKIE = "faclis-session";
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7;

export type SessionPayload = {
  userId: string;
  householdId: string;
  username: string;
  sessionVersion: number;
};

function parsePayload(payload: Record<string, unknown>): SessionPayload | null {
  const userId = payload.sub;
  const householdId = payload.householdId;
  const username = payload.username;
  const sessionVersionRaw = payload.sessionVersion;
  if (
    typeof userId !== "string" ||
    typeof householdId !== "string" ||
    typeof username !== "string"
  ) {
    return null;
  }
  let version = 0;
  if (sessionVersionRaw !== undefined) {
    const parsed =
      typeof sessionVersionRaw === "number"
        ? sessionVersionRaw
        : typeof sessionVersionRaw === "string"
          ? Number(sessionVersionRaw)
          : NaN;
    if (!Number.isFinite(parsed) || parsed < 0) return null;
    version = parsed;
  }
  return { userId, householdId, username, sessionVersion: version };
}

export async function createSessionToken(
  session: SessionPayload,
): Promise<string> {
  const secret = getAuthSecretKey();
  return new SignJWT({
    householdId: session.householdId,
    username: session.username,
    sessionVersion: session.sessionVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(session.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SEC}s`)
    .sign(secret);
}

export async function verifySessionToken(
  token: string | undefined | null,
): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const secret = getAuthSecretKey();
    const { payload } = await jwtVerify(token, secret);
    return parsePayload(payload as Record<string, unknown>);
  } catch (e) {
    if (e instanceof ConfigError) return null;
    return null;
  }
}

async function sessionMatchesUserRecord(
  session: SessionPayload,
): Promise<boolean> {
  try {
    await connectDatabase();
  } catch {
    return false;
  }
  const user = await UserModel.findById(session.userId)
    .select("householdId sessionVersion")
    .lean();
  if (!user) return false;
  if (String(user.householdId) !== session.householdId) return false;
  return (user.sessionVersion ?? 0) === session.sessionVersion;
}

export async function getServerSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const session = await verifySessionToken(
    cookieStore.get(SESSION_COOKIE)?.value,
  );
  if (!session) return null;
  const valid = await sessionMatchesUserRecord(session);
  return valid ? session : null;
}

export async function requireServerSession(): Promise<SessionPayload> {
  const session = await getServerSession();
  if (!session) redirect("/login");
  return session;
}

export async function getSessionFromRequest(
  request: NextRequest,
): Promise<SessionPayload | null> {
  const session = await verifySessionToken(
    request.cookies.get(SESSION_COOKIE)?.value,
  );
  if (!session) return null;
  const valid = await sessionMatchesUserRecord(session);
  return valid ? session : null;
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
  };
}