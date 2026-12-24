/**
 * Populates brqa_a_cp33b on faclis_test with sample monthly/weekly data for browser QA.
 */
import mongoose from "mongoose";
import { FACLIS_TEST_DB_NAME, getTestMongoUri } from "../src/lib/db/config";
import { connectDatabase } from "../src/lib/db/connect";
import { UserModel } from "../src/lib/db/models/User";
import { CategoryModel } from "../src/lib/db/models/Category";
import { MonthlyCategoryPlanDefaultModel } from "../src/lib/db/models/MonthlyCategoryPlanDefault";
import { TransactionModel } from "../src/lib/db/models/Transaction";
import { ilsToAgorot } from "../src/lib/domain/money";
import {
  getCurrentReportingMonth,
  reportingMonthToKey,
} from "../src/lib/dates/reporting-month";
import {
  israelCalendarDateISO,
  weekSundayContaining,
} from "../src/lib/dates/israel-week";
import { shiftMonthKey } from "../src/lib/finance/month-key";
import { WeeklyBudgetOverrideModel } from "../src/lib/db/models/WeeklyBudgetOverride";

const QA_USERNAME = "brqa_a_cp33b";

async function main() {
  process.env.FACLIS_INTEGRATION_TEST = "1";
  getTestMongoUri();
  await connectDatabase();
  const dbName = mongoose.connection.db?.databaseName;
  if (dbName !== FACLIS_TEST_DB_NAME) {
    throw new Error(`Refusing: connected to ${dbName}`);
  }
  console.log(`verified database: ${dbName}`);

  const user = await UserModel.findOne({ username: QA_USERNAME }).lean();
  if (!user) throw new Error(`${QA_USERNAME} not found — run seed-qa-browser-users.ts`);

  const householdId = user.householdId;
  const monthKey = reportingMonthToKey(getCurrentReportingMonth(new Date()));

  const expenseCat = await CategoryModel.findOne({
    householdId,
    kinds: "expense",
    archived: false,
  });
  const savingsCat = await CategoryModel.findOne({
    householdId,
    kinds: "savings",
    archived: false,
  });
  const investCat = await CategoryModel.findOne({
    householdId,
    kinds: "investment",
    archived: false,
  });
  if (!expenseCat || !savingsCat || !investCat) {
    throw new Error("missing default categories");
  }

  const existing = await MonthlyCategoryPlanDefaultModel.countDocuments({
    householdId,
    categoryId: expenseCat._id,
    effectiveFromMonthKey: monthKey,
  });
  if (existing === 0) {
    await MonthlyCategoryPlanDefaultModel.create({
      householdId,
      categoryId: expenseCat._id,
      effectiveFromMonthKey: monthKey,
      amountAgorot: ilsToAgorot(1800),
      enabled: true,
    });
    await MonthlyCategoryPlanDefaultModel.create({
      householdId,
      categoryId: savingsCat._id,
      effectiveFromMonthKey: monthKey,
      amountAgorot: ilsToAgorot(1000),
      enabled: true,
    });
    await MonthlyCategoryPlanDefaultModel.create({
      householdId,
      categoryId: investCat._id,
      effectiveFromMonthKey: monthKey,
      amountAgorot: ilsToAgorot(500),
      enabled: true,
    });
    console.log(`monthly plans for ${monthKey}`);
  } else {
    console.log("monthly plans already present");
  }

  const start = `${monthKey}-01`;
  const hasTx = await TransactionModel.exists({
    householdId,
    effectiveDateISO: { $gte: start },
    description: "cp42 browser qa expense",
  });
  if (!hasTx) {
    await TransactionModel.create({
      householdId,
      kind: "expense",
      amountAgorot: ilsToAgorot(400),
      description: "cp42 browser qa expense",
      categoryId: expenseCat._id,
      effectiveDateISO: `${monthKey}-10`,
    });
    await TransactionModel.create({
      householdId,
      kind: "savings",
      amountAgorot: ilsToAgorot(300),
      description: "cp42 browser qa savings",
      categoryId: savingsCat._id,
      effectiveDateISO: `${monthKey}-12`,
    });
    console.log("sample transactions created");
  } else {
    console.log("sample transactions already present");
  }

  const todayISO = israelCalendarDateISO();
  const weekSunday = weekSundayContaining(todayISO);
  await WeeklyBudgetOverrideModel.findOneAndUpdate(
    { householdId, weekSundayISO: weekSunday },
    {
      householdId,
      weekSundayISO: weekSunday,
      budgetAgorot: ilsToAgorot(1500),
    },
    { upsert: true },
  );
  const hasWeeklyTx = await TransactionModel.exists({
    householdId,
    weeklyBudgetId: weekSunday,
    description: "cp41 browser qa weekly expense",
  });
  if (!hasWeeklyTx) {
    await TransactionModel.create({
      householdId,
      kind: "expense",
      amountAgorot: ilsToAgorot(1050),
      description: "cp41 browser qa weekly expense",
      categoryId: expenseCat._id,
      effectiveDateISO: todayISO,
      weeklyBudgetId: weekSunday,
    });
    console.log(`weekly budget sample for ${weekSunday}`);
  }

  const prevMonthKey = shiftMonthKey(monthKey, -1);
  await MonthlyCategoryPlanDefaultModel.findOneAndUpdate(
    {
      householdId,
      categoryId: expenseCat._id,
      effectiveFromMonthKey: prevMonthKey,
    },
    {
      householdId,
      categoryId: expenseCat._id,
      effectiveFromMonthKey: prevMonthKey,
      amountAgorot: ilsToAgorot(1000),
      enabled: true,
    },
    { upsert: true },
  );
  const prevMonthExpenseExists = await TransactionModel.exists({
    householdId,
    description: "cp42 prev month expense summary",
  });
  if (!prevMonthExpenseExists) {
    const mid = `${prevMonthKey}-15`;
    await TransactionModel.create({
      householdId,
      kind: "expense",
      amountAgorot: ilsToAgorot(600),
      description: "cp42 prev month expense summary",
      categoryId: expenseCat._id,
      effectiveDateISO: mid,
    });
    console.log(`previous month tx for ${prevMonthKey}`);
  }

  await mongoose.disconnect();
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});