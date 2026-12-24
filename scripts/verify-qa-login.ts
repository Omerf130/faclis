import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { FACLIS_TEST_DB_NAME, getTestMongoUri } from "../src/lib/db/config";
import { connectDatabase } from "../src/lib/db/connect";
import { UserModel } from "../src/lib/db/models/User";

async function main() {
  process.env.FACLIS_INTEGRATION_TEST = "1";
  getTestMongoUri();
  await connectDatabase();
  const db = mongoose.connection.db?.databaseName;
  console.log("db", db);
  if (db !== FACLIS_TEST_DB_NAME) throw new Error("wrong db");
  const u = await UserModel.findOne({ username: "brqa_a_cp33b" }).lean();
  if (!u) throw new Error("user missing");
  const ok = await bcrypt.compare("QaTestPass1!", u.passwordHash);
  console.log("passwordValid", ok);
  await mongoose.disconnect();
}

main();