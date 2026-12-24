import {
  checkPersistedRateLimit,
  clearPersistedRateLimit,
  recordPersistedRateAttempt,
} from "@/lib/auth/rate-limit-store";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;
const REGISTER_WINDOW_MS = 60 * 60 * 1000;
const REGISTER_MAX_ATTEMPTS = 20;

const LOGIN_SCOPE = "login";
const REGISTER_SCOPE = "register";

export async function checkLoginRateLimit(key: string): Promise<{
  allowed: boolean;
  retryAfterMs?: number;
}> {
  return checkPersistedRateLimit(
    LOGIN_SCOPE,
    key,
    LOGIN_MAX_ATTEMPTS,
    LOGIN_WINDOW_MS,
  );
}

export async function recordFailedLogin(key: string): Promise<void> {
  await recordPersistedRateAttempt(LOGIN_SCOPE, key, LOGIN_WINDOW_MS);
}

export async function clearLoginAttempts(key: string): Promise<void> {
  await clearPersistedRateLimit(LOGIN_SCOPE, key);
}

export async function checkRegisterRateLimit(key: string): Promise<{
  allowed: boolean;
  retryAfterMs?: number;
}> {
  return checkPersistedRateLimit(
    REGISTER_SCOPE,
    key,
    REGISTER_MAX_ATTEMPTS,
    REGISTER_WINDOW_MS,
  );
}

export async function recordRegisterAttempt(key: string): Promise<void> {
  await recordPersistedRateAttempt(REGISTER_SCOPE, key, REGISTER_WINDOW_MS);
}