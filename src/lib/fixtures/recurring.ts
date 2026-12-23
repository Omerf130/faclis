import { ilsToAgorot } from "@/lib/domain/money";
import type { UpcomingRecurring } from "@/lib/fixtures/types";

/** Upcoming scheduled debits (not in completed monthly totals). */
export const UPCOMING_RECURRING: UpcomingRecurring[] = [
  {
    id: "rec-electric",
    kind: "expense",
    amountAgorot: ilsToAgorot(430),
    scheduledDateISO: "2026-12-28",
    description: "חשמל",
  },
  {
    id: "rec-cell",
    kind: "expense",
    amountAgorot: ilsToAgorot(120),
    scheduledDateISO: "2026-12-29",
    description: "סלולר",
  },
  {
    id: "rec-internet",
    kind: "expense",
    amountAgorot: ilsToAgorot(99),
    scheduledDateISO: "2026-12-30",
    description: "אינטרנט",
  },
  {
    id: "rec-insurance",
    kind: "expense",
    amountAgorot: ilsToAgorot(210),
    scheduledDateISO: "2027-01-02",
    description: "ביטוח רכב",
  },
];

export const UPCOMING_RANGE_LABEL = "28 בדצמ׳ 2026 – 2 בינו׳ 2027";