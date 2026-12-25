import { PWA_PUBLIC_EXACT, PWA_PUBLIC_PATH_PREFIXES } from "@/lib/pwa/constants";

/** PWA assets must bypass session redirects and month canonicalization. */
export function isPwaPublicPath(pathname: string): boolean {
  if ((PWA_PUBLIC_EXACT as readonly string[]).includes(pathname)) return true;
  return PWA_PUBLIC_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}