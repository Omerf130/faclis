/**
 * Confirms QA seed markers exist on faclis_test (run before browser QA).
 */
import mongoose from "mongoose";
import { FACLIS_TEST_DB_NAME, getTestMongoUri } from "../src/lib/db/config";
import { connectDatabase } from "../src/lib/db/connect";
import { TransactionModel } from "../src/lib/db/models/Transaction";
import { UserModel } from "../src/lib/db/models/User";

async function main() {
  process.env.FACLIS_INTEGRATION_TEST = "1";
  getTestMongoUri();
  await connectDatabase();
  const db = mongoose.connection.db?.databaseName;
  if (db !== FACLIS_TEST_DB_NAME) {
    throw new Error(`Expected ${FACLIS_TEST_DB_NAME}, got ${db}`);
  }
  const user = await UserModel.findOne({ username: "brqa_a_cp33b" }).lean();
  if (!user) throw new Error("QA user missing");
  const marker = await TransactionModel.exists({
    householdId: user.householdId,
    description: "cp42 browser qa expense",
  });
  if (!marker) throw new Error("QA marker transaction missing");
  console.log("OK faclis_test + QA markers for brqa_a_cp33b");
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});