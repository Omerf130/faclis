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

/** Isolated database for integration tests — never use production `faclis`. */
export const FACLIS_TEST_DB_NAME = "faclis_test";

export function getTestMongoUri(): string {
  const uri = process.env.MONGODB_URI_TEST?.trim();
  if (!uri) {
    throw new ConfigError(
      "MONGODB_URI_TEST לא הוגדר. הוסיפו ל-.env.local חיבור MongoDB נפרד למסד faclis_test לבדיקות אינטגרציה.",
    );
  }
  return uri;
}

export function isIntegrationTestRun(): boolean {
  return process.env.FACLIS_INTEGRATION_TEST === "1";
}

export function getActiveDbName(): string {
  return isIntegrationTestRun() ? FACLIS_TEST_DB_NAME : FACLIS_DB_NAME;
}

export function getMongoUriForRuntime(): string {
  return isIntegrationTestRun() ? getTestMongoUri() : getMongoUri();
}