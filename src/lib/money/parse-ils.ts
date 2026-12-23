import type { Agorot } from "@/lib/domain/money";
const ILS_INPUT_RE = /^\s*(\d+)(?:[.,](\d{0,2}))?\s*$/;

export type ParseIlsResult =
  | { ok: true; agorot: Agorot }
  | { ok: false; errorHe: string };

export function parseIlsInputToAgorot(raw: string): ParseIlsResult {
  const normalized = raw.trim().replace(/\s/g, "").replace(/,/g, ".");
  if (!normalized) {
    return { ok: false, errorHe: "יש להזין סכום" };
  }

  const match = ILS_INPUT_RE.exec(normalized);
  if (!match) {
    return { ok: false, errorHe: "סכום לא תקין" };
  }

  const whole = Number(match[1]);
  const frac = match[2] ?? "";
  if (frac.length > 2) {
    return { ok: false, errorHe: "עד שתי ספרות אחרי הנקודה" };
  }

  const agorotFraction = frac.padEnd(2, "0").slice(0, 2);
  const agorot = whole * 100 + Number(agorotFraction || 0);
  if (!Number.isFinite(agorot) || agorot < 1) {
    return { ok: false, errorHe: "הסכום חייב להיות חיובי" };
  }

  return { ok: true, agorot: agorot as Agorot };
}

export function ilsNumberToAgorot(ils: number): Agorot | null {
  if (!Number.isFinite(ils) || ils <= 0) return null;
  const agorot = Math.round(ils * 100);
  if (agorot < 1) return null;
  return agorot as Agorot;
}