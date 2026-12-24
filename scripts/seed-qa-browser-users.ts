/**
 * Creates two QA users on faclis_test only (for manual/browser QA).
 * Requires MONGODB_URI_TEST and AUTH_SECRET in environment.
 */
import { FACLIS_TEST_DB_NAME, getTestMongoUri } from "../src/lib/db/config";
import { connectDatabase } from "../src/lib/db/connect";
import { registerPersonalWorkspace } from "../src/lib/auth/register-user";
import { UserModel } from "../src/lib/db/models/User";

const QA_USERS = [
  {
    username: "brqa_a_cp33b",
    password: "QaTestPass1!",
    firstName: "בדיקה",
    lastName: "א",
  },
  {
    username: "brqa_b_cp33b",
    password: "QaTestPass1!",
    firstName: "בדיקה",
    lastName: "ב",
  },
] as const;

async function main() {
  process.env.FACLIS_INTEGRATION_TEST = "1";
  getTestMongoUri();
  await connectDatabase();
  const dbName = (await import("mongoose")).default.connection.db?.databaseName;
  if (dbName !== FACLIS_TEST_DB_NAME) {
    throw new Error(`Refusing to seed: connected to ${dbName}`);
  }

  for (const u of QA_USERS) {
    const existing = await UserModel.findOne({ username: u.username }).lean();
    if (existing) {
      console.log(`exists: ${u.username}`);
      continue;
    }
    const r = await registerPersonalWorkspace({
      username: u.username,
      password: u.password,
      firstName: u.firstName,
      lastName: u.lastName,
    });
    if (!r.ok) throw new Error(`Failed ${u.username}: ${r.errorHe}`);
    console.log(`created: ${u.username}`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});