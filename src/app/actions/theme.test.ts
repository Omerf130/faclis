import { beforeEach, describe, expect, it, vi } from "vitest";

const { cookiesMock, revalidatePathMock, getServerSessionMock, updateMock } = vi.hoisted(
  () => ({
    cookiesMock: vi.fn(),
    revalidatePathMock: vi.fn(),
    getServerSessionMock: vi.fn(),
    updateMock: vi.fn(),
  }),
);

vi.mock("next/headers", () => ({ cookies: cookiesMock, headers: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
  revalidateTag: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getServerSession: getServerSessionMock }));
vi.mock("@/lib/user/theme-service", () => ({ updateUserThemePreference: updateMock }));

const { setThemePreferenceAction } = await import("@/app/actions/theme");

const session = {
  userId: "507f1f77bcf86cd799439011",
  householdId: "507f1f77bcf86cd799439012",
  username: "u",
  sessionVersion: 0,
};

describe("setThemePreferenceAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("saves for the session user without touching cookies or revalidating the route", async () => {
    getServerSessionMock.mockResolvedValue(session);
    updateMock.mockResolvedValue({ ok: true, theme: "light" });

    const res = await setThemePreferenceAction("light");

    expect(res).toEqual({ ok: true, theme: "light" });
    expect(updateMock).toHaveBeenCalledWith(session, "light");
    expect(cookiesMock).not.toHaveBeenCalled();
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated calls without writing", async () => {
    getServerSessionMock.mockResolvedValue(null);

    const res = await setThemePreferenceAction("light");

    expect(res.ok).toBe(false);
    expect(updateMock).not.toHaveBeenCalled();
    expect(cookiesMock).not.toHaveBeenCalled();
  });
});