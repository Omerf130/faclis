import { ilsToAgorot } from "@/lib/domain/money";
import type { MonthlyCategoryBudget } from "@/lib/fixtures/types";

/** Sample category budgets (agorot) — demo month alignment. */
export const DEMO_MONTHLY_CATEGORY_BUDGETS: MonthlyCategoryBudget[] = [
  { categoryId: "food", allocatedAgorot: ilsToAgorot(2200) },
  { categoryId: "housing", allocatedAgorot: ilsToAgorot(4200) },
  { categoryId: "transport", allocatedAgorot: ilsToAgorot(1300) },
  { categoryId: "leisure", allocatedAgorot: ilsToAgorot(900) },
];