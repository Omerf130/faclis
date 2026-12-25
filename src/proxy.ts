import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  parseReportingMonthKey,
  REPORTING_MONTH_PARAM,
  resolveReportingMonthKey,
} from "@/lib/dates/reporting-month";
import { getSessionFromRequest, SESSION_COOKIE } from "@/lib/auth/session";
import { isPwaPublicPath } from "@/lib/pwa/public-routes";

const REPORTING_MONTH_COOKIE = "reporting-month";
const PUBLIC_PATHS = ["/login", "/register"];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

function safeCallbackUrl(request: NextRequest): string {
  const path = request.nextUrl.pathname + request.nextUrl.search;
  if (path.startsWith("/login") || path.startsWith("/register")) return "/";
  return path;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isPwaPublicPath(pathname)) {
    return NextResponse.next();
  }
  const session = await getSessionFromRequest(request);

  if (!isPublicPath(pathname) && !session) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("callbackUrl", safeCallbackUrl(request));
    return NextResponse.redirect(loginUrl);
  }

  if (
    (pathname === "/login" || pathname === "/register") &&
    session
  ) {
    const dest = request.nextUrl.searchParams.get("callbackUrl");
    const target =
      dest && dest.startsWith("/") && !dest.startsWith("//") ? dest : "/";
    return NextResponse.redirect(new URL(target, request.url));
  }

  const isLogin = pathname === "/login" || pathname === "/register";

  const raw = request.nextUrl.searchParams.get(REPORTING_MONTH_PARAM);
  const canonical = resolveReportingMonthKey(raw, new Date());

  const needsMonthRedirect =
    !isLogin &&
    (raw === null || (raw !== null && parseReportingMonthKey(raw) === null));

  const applyCookie = (response: NextResponse) => {
    if (!isLogin) {
      response.cookies.set(REPORTING_MONTH_COOKIE, canonical, {
        path: "/",
        sameSite: "lax",
        httpOnly: true,
      });
      response.headers.set("x-reporting-month", canonical);
    }
    return response;
  };

  if (needsMonthRedirect) {
    const url = request.nextUrl.clone();
    url.searchParams.set(REPORTING_MONTH_PARAM, canonical);
    return applyCookie(NextResponse.redirect(url));
  }

  const response = NextResponse.next();
  if (!session && pathname !== "/login") {
    response.cookies.delete(SESSION_COOKIE);
  }
  return applyCookie(response);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};