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