import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight,
  BarChart3,
  LayoutDashboard,
  Repeat,
  Settings,
  Tags,
  Wallet,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export const MAIN_NAV_ITEMS: NavItem[] = [
  { href: "/", label: "סקירה כללית", icon: LayoutDashboard },
  { href: "/transactions", label: "תנועות", icon: ArrowLeftRight },
  { href: "/budgets", label: "תקציבים", icon: Wallet },
  { href: "/recurring", label: "תנועות קבועות", icon: Repeat },
  { href: "/reports", label: "דוחות וניתוחים", icon: BarChart3 },
  { href: "/categories", label: "קטגוריות", icon: Tags },
  { href: "/settings", label: "הגדרות", icon: Settings },
];

export function getPageTitle(pathname: string): string {
  const exact = MAIN_NAV_ITEMS.find((item) => item.href === pathname);
  if (exact) return exact.label;
  return "Faclis";
}