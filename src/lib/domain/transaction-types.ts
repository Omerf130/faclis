/** Financial transaction kinds — business logic deferred to later checkpoints. */
export type TransactionKind = "income" | "expense" | "savings" | "investment";

export const TRANSACTION_KIND_LABELS: Record<TransactionKind, string> = {
  income: "הכנסה",
  expense: "הוצאה",
  savings: "חיסכון",
  investment: "השקעה",
};

/** Dashboard metric cards */
export const TRANSACTION_KIND_LABELS_PLURAL: Record<TransactionKind, string> =
  {
    income: "הכנסות",
    expense: "הוצאות",
    savings: "חסכונות",
    investment: "השקעות",
  };

export const TRANSACTION_KIND_COLORS: Record<TransactionKind, string> = {
  income: "var(--color-income)",
  expense: "var(--color-expense)",
  savings: "var(--color-savings)",
  investment: "var(--color-investment)",
};