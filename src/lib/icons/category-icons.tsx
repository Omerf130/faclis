import {
  Car,
  Heart,
  Home,
  ShoppingCart,
  Sparkles,
  Zap,
  Circle,
  type LucideIcon,
} from "lucide-react";

const MAP: Record<string, LucideIcon> = {
  shopping: ShoppingCart,
  home: Home,
  car: Car,
  sparkles: Sparkles,
  heart: Heart,
  zap: Zap,
  circle: Circle,
};

/** True when `iconKey` maps to a specific (non-fallback) icon. */
export function hasSpecificCategoryIcon(iconKey: string): boolean {
  return iconKey !== "circle" && iconKey in MAP;
}

export function CategoryIcon({
  iconKey,
  size = 16,
}: {
  iconKey: string;
  size?: number;
}) {
  const Icon = MAP[iconKey] ?? Circle;
  return <Icon size={size} aria-hidden />;
}