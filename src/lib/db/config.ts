export class ConfigError extends Error {
  readonly code = "CONFIG_ERROR";
}

export function getMongoUri(): string {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new ConfigError(
      "MONGODB_URI לא הוגדר. העתיקו את .env.example ל-.env.local והוסיפו חיבור MongoDB Atlas למסד faclis.",
    );
  }
  return uri;
}

export function getAuthSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new ConfigError(
      "AUTH_SECRET חסר או קצר מדי. נדרשים לפחות 32 תווים ב-.env.local.",
    );
  }
  return new TextEncoder().encode(secret);
}

export const FACLIS_DB_NAME = "faclis";