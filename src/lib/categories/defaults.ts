import type { TransactionKind } from "@/lib/domain/transaction-types";

export type DefaultCategorySeed = {
  seedKey: string;
  nameHe: string;
  iconKey: string;
  color: string;
  kinds: TransactionKind[];
};

export const DEFAULT_CATEGORY_SEEDS: DefaultCategorySeed[] = [
  { seedKey: "exp-food", nameHe: "מזון וסופר", iconKey: "shopping", color: "#39E58C", kinds: ["expense"] },
  { seedKey: "exp-housing", nameHe: "דיור", iconKey: "home", color: "#FF627D", kinds: ["expense"] },
  { seedKey: "exp-transport", nameHe: "רכב ותחבורה", iconKey: "car", color: "#49B5FF", kinds: ["expense"] },
  { seedKey: "exp-leisure", nameHe: "פנאי ובילויים", iconKey: "sparkles", color: "#B779FF", kinds: ["expense"] },
  { seedKey: "exp-health", nameHe: "בריאות", iconKey: "heart", color: "#F59E0B", kinds: ["expense"] },
  { seedKey: "exp-utilities", nameHe: "חשבונות", iconKey: "zap", color: "#94A3B8", kinds: ["expense"] },
  { seedKey: "exp-shopping", nameHe: "קניות", iconKey: "shopping", color: "#60A5FA", kinds: ["expense"] },
  { seedKey: "exp-other", nameHe: "אחר", iconKey: "circle", color: "#64748B", kinds: ["expense"] },
  { seedKey: "inc-salary", nameHe: "משכורת", iconKey: "wallet", color: "#39E58C", kinds: ["income"] },
  { seedKey: "inc-business", nameHe: "הכנסות מהעסק", iconKey: "trending", color: "#34D399", kinds: ["income"] },
  { seedKey: "inc-refund", nameHe: "החזרים", iconKey: "arrow", color: "#2DD4BF", kinds: ["income"] },
  { seedKey: "inc-other", nameHe: "אחר", iconKey: "circle", color: "#64748B", kinds: ["income"] },
  { seedKey: "sav-family", nameHe: "חיסכון משפחתי", iconKey: "piggy", color: "#49B5FF", kinds: ["savings"] },
  { seedKey: "sav-emergency", nameHe: "קרן חירום", iconKey: "shield", color: "#38BDF8", kinds: ["savings"] },
  { seedKey: "sav-deposit", nameHe: "פיקדון", iconKey: "bank", color: "#0EA5E9", kinds: ["savings"] },
  { seedKey: "inv-stocks", nameHe: "מניות", iconKey: "trending", color: "#B779FF", kinds: ["investment"] },
  { seedKey: "inv-funds", nameHe: "קרנות", iconKey: "chart", color: "#A78BFA", kinds: ["investment"] },
  { seedKey: "inv-pension", nameHe: "קופת גמל", iconKey: "briefcase", color: "#8B5CF6", kinds: ["investment"] },
  { seedKey: "inv-other", nameHe: "אחר", iconKey: "circle", color: "#64748B", kinds: ["investment"] },
];