const USERNAME_RE = /^[a-z0-9][a-z0-9_-]{1,62}[a-z0-9]$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateUsername(username: string):
  | { ok: true; username: string }
  | { ok: false; errorHe: string } {
  const normalized = normalizeUsername(username);
  if (normalized.length < 3) {
    return { ok: false, errorHe: "שם המשתמש חייב להכיל לפחות 3 תווים" };
  }
  if (normalized.length > 64) {
    return { ok: false, errorHe: "שם המשתמש ארוך מדי" };
  }
  if (!USERNAME_RE.test(normalized)) {
    return {
      ok: false,
      errorHe:
        "שם משתמש יכול לכלול אותיות באנגלית קטנות, מספרים, מקף וקו תחתון",
    };
  }
  return { ok: true, username: normalized };
}

export function validatePersonName(
  raw: string,
  label: string,
):
  | { ok: true; value: string }
  | { ok: false; errorHe: string } {
  const value = raw.trim().replace(/\s+/g, " ");
  if (value.length < 1) {
    return { ok: false, errorHe: `יש להזין ${label}` };
  }
  if (value.length > 80) {
    return { ok: false, errorHe: `${label} ארוך מדי` };
  }
  return { ok: true, value };
}

export function validatePassword(
  password: string,
): { ok: true } | { ok: false; errorHe: string } {
  if (password.length < 8) {
    return { ok: false, errorHe: "הסיסמה חייבת להכיל לפחות 8 תווים" };
  }
  if (password.length > 128) {
    return { ok: false, errorHe: "הסיסמה ארוכה מדי" };
  }
  return { ok: true };
}

export function validatePasswordConfirmation(
  password: string,
  confirm: string,
): { ok: true } | { ok: false; errorHe: string } {
  if (password !== confirm) {
    return { ok: false, errorHe: "אימות הסיסמה אינו תואם" };
  }
  return { ok: true };
}