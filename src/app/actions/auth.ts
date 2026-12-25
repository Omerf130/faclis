"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { connectDatabase } from "@/lib/db/connect";
import { UserModel } from "@/lib/db/models/User";
import {
  clearLoginAttempts,
  checkLoginRateLimit,
  checkRegisterRateLimit,
  recordFailedLogin,
  recordRegisterAttempt,
} from "@/lib/auth/rate-limit";
import {
  validatePassword,
  validatePasswordConfirmation,
  validatePersonName,
  validateUsername,
} from "@/lib/auth/validation";
import { registerPersonalWorkspace } from "@/lib/auth/register-user";
import {
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieOptions,
} from "@/lib/auth/session";
import { ensureDefaultCategories } from "@/lib/categories/ensure-defaults";
import {
  DEFAULT_THEME,
  THEME_HINT_COOKIE,
  resolveThemePreference,
  themeHintCookieOptions,
} from "@/lib/user/theme";

export type LoginState = {
  error?: string;
};

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const callbackUrl = String(formData.get("callbackUrl") ?? "/");

  const headerList = await headers();
  const ip =
    headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    headerList.get("x-real-ip") ??
    "local";
  const rateKey = `${ip}:${username || "unknown"}`;
  const rate = await checkLoginRateLimit(rateKey);
  if (!rate.allowed) {
    return { error: "יותר מדי ניסיונות. נסו שוב מאוחר יותר." };
  }

  if (!username || !password) {
    await recordFailedLogin(rateKey);
    return { error: "שם משתמש או סיסמה שגויים" };
  }

  try {
    await connectDatabase();
  } catch {
    return { error: "שירות זמנית לא זמין. בדקו את הגדרות מסד הנתונים." };
  }

  const user = await UserModel.findOne({ username }).lean();
  if (!user) {
    await recordFailedLogin(rateKey);
    return { error: "שם משתמש או סיסמה שגויים" };
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    await recordFailedLogin(rateKey);
    return { error: "שם משתמש או סיסמה שגויים" };
  }

  await clearLoginAttempts(rateKey);
  await ensureDefaultCategories(String(user.householdId));

  const token = await createSessionToken({
    userId: String(user._id),
    householdId: String(user.householdId),
    username: user.username,
    sessionVersion: user.sessionVersion ?? 0,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions());
  cookieStore.set(
    THEME_HINT_COOKIE,
    resolveThemePreference(user.themePreference),
    themeHintCookieOptions(),
  );

  const safeCallback =
    callbackUrl.startsWith("/") && !callbackUrl.startsWith("//")
      ? callbackUrl
      : "/";
  redirect(safeCallback);
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  cookieStore.set(THEME_HINT_COOKIE, "", { ...themeHintCookieOptions(), maxAge: 0 });
  redirect("/login");
}

export type RegisterState = {
  error?: string;
  fieldErrors?: Partial<
    Record<
      "firstName" | "lastName" | "username" | "password" | "confirmPassword",
      string
    >
  >;
};

export async function registerAction(
  _prev: RegisterState,
  formData: FormData,
): Promise<RegisterState> {
  const headerList = await headers();
  const ip =
    headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    headerList.get("x-real-ip") ??
    "local";
  const rateKey = `register:${ip}`;
  const rate = await checkRegisterRateLimit(rateKey);
  if (!rate.allowed) {
    return { error: "יותר מדי ניסיונות הרשמה. נסו שוב מאוחר יותר." };
  }

  const firstName = validatePersonName(
    String(formData.get("firstName") ?? ""),
    "שם פרטי",
  );
  const lastName = validatePersonName(
    String(formData.get("lastName") ?? ""),
    "שם משפחה",
  );
  const username = validateUsername(String(formData.get("username") ?? ""));
  const password = validatePassword(String(formData.get("password") ?? ""));
  const confirm = validatePasswordConfirmation(
    String(formData.get("password") ?? ""),
    String(formData.get("confirmPassword") ?? ""),
  );

  const fieldErrors: RegisterState["fieldErrors"] = {};
  if (!firstName.ok) fieldErrors.firstName = firstName.errorHe;
  if (!lastName.ok) fieldErrors.lastName = lastName.errorHe;
  if (!username.ok) fieldErrors.username = username.errorHe;
  if (!password.ok) fieldErrors.password = password.errorHe;
  if (!confirm.ok) fieldErrors.confirmPassword = confirm.errorHe;
  if (Object.keys(fieldErrors).length > 0) {
    await recordRegisterAttempt(rateKey);
    return { fieldErrors };
  }

  if (
    !firstName.ok ||
    !lastName.ok ||
    !username.ok ||
    !password.ok ||
    !confirm.ok
  ) {
    return { error: "נתוני ההרשמה אינם תקינים" };
  }

  try {
    await connectDatabase();
  } catch {
    await recordRegisterAttempt(rateKey);
    return { error: "שירות זמנית לא זמין. בדקו את הגדרות מסד הנתונים." };
  }

  const result = await registerPersonalWorkspace({
    username: username.username,
    password: String(formData.get("password") ?? ""),
    firstName: firstName.value,
    lastName: lastName.value,
  });

  if (!result.ok) {
    await recordRegisterAttempt(rateKey);
    if (result.code === "DUPLICATE_USERNAME") {
      return { fieldErrors: { username: result.errorHe } };
    }
    return { error: result.errorHe };
  }

  const token = await createSessionToken({
    userId: result.userId,
    householdId: result.householdId,
    username: result.username,
    sessionVersion: result.sessionVersion,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions());
  cookieStore.set(THEME_HINT_COOKIE, DEFAULT_THEME, themeHintCookieOptions());
  redirect("/");
}