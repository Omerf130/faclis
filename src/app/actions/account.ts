"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { connectDatabase } from "@/lib/db/connect";
import { UserModel } from "@/lib/db/models/User";
import { requireCurrentUser } from "@/lib/auth/current-user";
import {
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieOptions,
} from "@/lib/auth/session";
import {
  validatePassword,
  validatePasswordConfirmation,
  validatePersonName,
} from "@/lib/auth/validation";

export type AccountActionResult =
  | { ok: true }
  | { ok: false; errorHe: string };

export type ProfileFormState = {
  error?: string;
  success?: string;
};

export async function updateProfileAction(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const current = await requireCurrentUser();
  const firstName = validatePersonName(
    String(formData.get("firstName") ?? ""),
    "שם פרטי",
  );
  const lastName = validatePersonName(
    String(formData.get("lastName") ?? ""),
    "שם משפחה",
  );
  if (!firstName.ok) return { error: firstName.errorHe };
  if (!lastName.ok) return { error: lastName.errorHe };

  await connectDatabase();
  await UserModel.updateOne(
    { _id: current.id },
    { $set: { firstName: firstName.value, lastName: lastName.value } },
  );

  revalidatePath("/");
  revalidatePath("/settings");
  return { success: "הפרופיל עודכן בהצלחה" };
}

export type PasswordFormState = {
  error?: string;
  success?: string;
};

export async function changePasswordAction(
  _prev: PasswordFormState,
  formData: FormData,
): Promise<PasswordFormState> {
  const current = await requireCurrentUser();
  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = validatePassword(String(formData.get("newPassword") ?? ""));
  const confirm = validatePasswordConfirmation(
    String(formData.get("newPassword") ?? ""),
    String(formData.get("confirmPassword") ?? ""),
  );

  if (!currentPassword) {
    return { error: "יש להזין את הסיסמה הנוכחית" };
  }
  if (!newPassword.ok) return { error: newPassword.errorHe };
  if (!confirm.ok) return { error: confirm.errorHe };

  await connectDatabase();
  const user = await UserModel.findById(current.id);
  if (!user) return { error: "המשתמש לא נמצא" };

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    return { error: "הסיסמה הנוכחית שגויה" };
  }

  const sameAsOld = await bcrypt.compare(
    String(formData.get("newPassword") ?? ""),
    user.passwordHash,
  );
  if (sameAsOld) {
    return { error: "בחרו סיסמה חדשה שונה מהנוכחית" };
  }

  user.passwordHash = await bcrypt.hash(
    String(formData.get("newPassword") ?? ""),
    12,
  );
  user.sessionVersion = (user.sessionVersion ?? 0) + 1;
  await user.save();

  const token = await createSessionToken({
    userId: String(user._id),
    householdId: String(user.householdId),
    username: user.username,
    sessionVersion: user.sessionVersion,
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions());

  revalidatePath("/settings");
  return { success: "הסיסמה עודכנה. ההתחברות הפעילה נשמרה; סשנים ישנים בוטלו." };
}