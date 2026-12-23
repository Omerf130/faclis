export type ExpenseCategory = {
  id: string;
  nameHe: string;
  color: string;
  iconKey: string;
};

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  { id: "food", nameHe: "מזון וסופר", color: "#39E58C", iconKey: "shopping" },
  { id: "housing", nameHe: "דיור", color: "#FF627D", iconKey: "home" },
  { id: "transport", nameHe: "רכב ותחבורה", color: "#49B5FF", iconKey: "car" },
  { id: "leisure", nameHe: "פנאי ובילויים", color: "#B779FF", iconKey: "sparkles" },
  { id: "health", nameHe: "בריאות", color: "#F59E0B", iconKey: "heart" },
  { id: "utilities", nameHe: "חשבונות", color: "#94A3B8", iconKey: "zap" },
];

export const CATEGORY_BY_ID = Object.fromEntries(
  EXPENSE_CATEGORIES.map((c) => [c.id, c]),
) as Record<string, ExpenseCategory>;