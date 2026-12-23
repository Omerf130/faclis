export type UserNameFields = {
  firstName?: string | null;
  lastName?: string | null;
  username: string;
};

export function normalizePersonName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function greetingFirstName(user: UserNameFields): string {
  const first = normalizePersonName(user.firstName ?? "");
  if (first.length > 0) return first;
  return user.username;
}

export function displayFullName(user: UserNameFields): string {
  const first = normalizePersonName(user.firstName ?? "");
  const last = normalizePersonName(user.lastName ?? "");
  const combined = [first, last].filter(Boolean).join(" ");
  if (combined.length > 0) return combined;
  return user.username;
}

export function avatarInitials(user: UserNameFields): string {
  const first = normalizePersonName(user.firstName ?? "");
  const last = normalizePersonName(user.lastName ?? "");
  if (first && last) {
    return `${first.charAt(0)}${last.charAt(0)}`;
  }
  if (first.length >= 2) return first.slice(0, 2);
  if (first.length === 1) return first;
  const un = user.username.trim();
  if (un.length >= 2) return un.slice(0, 2);
  return un.slice(0, 1) || "?";
}