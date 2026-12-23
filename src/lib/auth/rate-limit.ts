type Bucket = { count: number; resetAt: number };

const loginBuckets = new Map<string, Bucket>();
const registerBuckets = new Map<string, Bucket>();

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;
const REGISTER_WINDOW_MS = 60 * 60 * 1000;
const REGISTER_MAX_ATTEMPTS = 20;

export function checkLoginRateLimit(key: string): {
  allowed: boolean;
  retryAfterMs?: number;
} {
  const now = Date.now();
  const bucket = loginBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    loginBuckets.set(key, { count: 0, resetAt: now + LOGIN_WINDOW_MS });
    return { allowed: true };
  }
  if (bucket.count >= LOGIN_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterMs: bucket.resetAt - now };
  }
  return { allowed: true };
}

export function recordFailedLogin(key: string): void {
  const now = Date.now();
  const bucket = loginBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    loginBuckets.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return;
  }
  bucket.count += 1;
}

export function clearLoginAttempts(key: string): void {
  loginBuckets.delete(key);
}

export function checkRegisterRateLimit(key: string): {
  allowed: boolean;
  retryAfterMs?: number;
} {
  const now = Date.now();
  const bucket = registerBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    registerBuckets.set(key, { count: 0, resetAt: now + REGISTER_WINDOW_MS });
    return { allowed: true };
  }
  if (bucket.count >= REGISTER_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterMs: bucket.resetAt - now };
  }
  return { allowed: true };
}

export function recordRegisterAttempt(key: string): void {
  const now = Date.now();
  const bucket = registerBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    registerBuckets.set(key, { count: 1, resetAt: now + REGISTER_WINDOW_MS });
    return;
  }
  bucket.count += 1;
}