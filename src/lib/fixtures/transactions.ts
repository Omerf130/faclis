import type { Agorot } from "@/lib/domain/money";
import { ilsToAgorot } from "@/lib/domain/money";
import type { SampleTransaction } from "@/lib/fixtures/types";

const a = (ils: number): Agorot => ilsToAgorot(ils);

/** Deterministic completed + scheduled sample ledger (agorot). */
export const SAMPLE_TRANSACTIONS: SampleTransaction[] = [
  // —— דצמבר 2026 (primary demo month) ——
  { id: "dec-26-salary", kind: "income", amountAgorot: a(15000), effectiveDateISO: "2026-12-01", description: "משכורת", status: "completed" },
  { id: "dec-26-rent", kind: "expense", amountAgorot: a(4200), effectiveDateISO: "2026-12-02", description: "שכירות", categoryId: "housing", status: "completed" },
  { id: "dec-26-super", kind: "expense", amountAgorot: a(400), effectiveDateISO: "2026-12-22", description: "סופרמרקט", categoryId: "food", weeklyBudgetId: "demo-week", status: "completed" },
  { id: "dec-26-groceries", kind: "expense", amountAgorot: a(1400), effectiveDateISO: "2026-12-06", description: "קניות מזון", categoryId: "food", status: "completed" },
  { id: "dec-26-fuel", kind: "expense", amountAgorot: a(350), effectiveDateISO: "2026-12-23", description: "דלק", categoryId: "transport", weeklyBudgetId: "demo-week", status: "completed" },
  { id: "dec-26-car-service", kind: "expense", amountAgorot: a(980), effectiveDateISO: "2026-12-09", description: "טיפול רכב", categoryId: "transport", status: "completed" },
  { id: "dec-26-cinema", kind: "expense", amountAgorot: a(280), effectiveDateISO: "2026-12-10", description: "קולנוע", categoryId: "leisure", status: "completed" },
  { id: "dec-26-dining", kind: "expense", amountAgorot: a(400), effectiveDateISO: "2026-12-11", description: "מסעדה", categoryId: "leisure", status: "completed" },
  { id: "dec-26-pharm", kind: "expense", amountAgorot: a(190), effectiveDateISO: "2026-12-12", description: "בית מרקחת", categoryId: "health", status: "completed" },
  { id: "dec-26-snacks", kind: "expense", amountAgorot: a(300), effectiveDateISO: "2026-12-14", description: "מזון מהיר", categoryId: "food", status: "completed" },
  { id: "dec-26-invest-week", kind: "investment", amountAgorot: a(300), effectiveDateISO: "2026-12-21", description: "קרן מדד (שבועי)", weeklyBudgetId: "demo-week", status: "completed" },
  { id: "dec-26-invest", kind: "investment", amountAgorot: a(1200), effectiveDateISO: "2026-12-18", description: "קרן מדד", status: "completed" },
  { id: "dec-26-save", kind: "savings", amountAgorot: a(2000), effectiveDateISO: "2026-12-20", description: "העברה לחיסכון", status: "completed" },
  { id: "dec-26-electric", kind: "expense", amountAgorot: a(430), effectiveDateISO: "2026-12-28", description: "חשמל", categoryId: "utilities", status: "scheduled" },

  // —— נובמבר 2026 ——
  { id: "nov-26-salary", kind: "income", amountAgorot: a(15000), effectiveDateISO: "2026-11-01", description: "משכורת", status: "completed" },
  { id: "nov-26-rent", kind: "expense", amountAgorot: a(4200), effectiveDateISO: "2026-11-02", description: "שכירות", categoryId: "housing", status: "completed" },
  { id: "nov-26-food", kind: "expense", amountAgorot: a(2100), effectiveDateISO: "2026-11-15", description: "מזון", categoryId: "food", status: "completed" },
  { id: "nov-26-car", kind: "expense", amountAgorot: a(980), effectiveDateISO: "2026-11-20", description: "רכב", categoryId: "transport", status: "completed" },
  { id: "nov-26-save", kind: "savings", amountAgorot: a(1800), effectiveDateISO: "2026-11-25", description: "חיסכון", status: "completed" },
  { id: "nov-26-invest", kind: "investment", amountAgorot: a(1200), effectiveDateISO: "2026-11-28", description: "השקעה", status: "completed" },

  // —— אוקטובר–יולי 2026 (trends) ——
  { id: "oct-26-in", kind: "income", amountAgorot: a(14800), effectiveDateISO: "2026-10-01", description: "משכורת", status: "completed" },
  { id: "oct-26-out", kind: "expense", amountAgorot: a(7900), effectiveDateISO: "2026-10-12", description: "הוצאות שוטפות", categoryId: "food", status: "completed" },
  { id: "oct-26-sav", kind: "savings", amountAgorot: a(1600), effectiveDateISO: "2026-10-20", description: "חיסכון", status: "completed" },
  { id: "oct-26-inv", kind: "investment", amountAgorot: a(1100), effectiveDateISO: "2026-10-22", description: "השקעה", status: "completed" },

  { id: "sep-26-in", kind: "income", amountAgorot: a(14700), effectiveDateISO: "2026-09-01", description: "משכורת", status: "completed" },
  { id: "sep-26-out", kind: "expense", amountAgorot: a(8200), effectiveDateISO: "2026-09-10", description: "הוצאות שוטפות", categoryId: "housing", status: "completed" },
  { id: "sep-26-sav", kind: "savings", amountAgorot: a(1500), effectiveDateISO: "2026-09-18", description: "חיסכון", status: "completed" },
  { id: "sep-26-inv", kind: "investment", amountAgorot: a(900), effectiveDateISO: "2026-09-25", description: "השקעה", status: "completed" },

  { id: "aug-26-in", kind: "income", amountAgorot: a(14600), effectiveDateISO: "2026-08-01", description: "משכורת", status: "completed" },
  { id: "aug-26-out", kind: "expense", amountAgorot: a(7600), effectiveDateISO: "2026-08-08", description: "הוצאות קיץ", categoryId: "leisure", status: "completed" },
  { id: "aug-26-sav", kind: "savings", amountAgorot: a(1400), effectiveDateISO: "2026-08-20", description: "חיסכון", status: "completed" },
  { id: "aug-26-inv", kind: "investment", amountAgorot: a(800), effectiveDateISO: "2026-08-28", description: "השקעה", status: "completed" },

  { id: "jul-26-in", kind: "income", amountAgorot: a(14500), effectiveDateISO: "2026-07-01", description: "משכורת", status: "completed" },
  { id: "jul-26-out", kind: "expense", amountAgorot: a(7400), effectiveDateISO: "2026-07-15", description: "הוצאות", categoryId: "food", status: "completed" },
  { id: "jul-26-sav", kind: "savings", amountAgorot: a(1300), effectiveDateISO: "2026-07-20", description: "חיסכון", status: "completed" },
  { id: "jul-26-inv", kind: "investment", amountAgorot: a(700), effectiveDateISO: "2026-07-25", description: "השקעה", status: "completed" },
];