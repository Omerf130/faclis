/**
 * Backfill first/last name on existing users (does not recreate accounts).
 * Usage: npx tsx scripts/backfill-user-profile.ts --username omerf130 --first-name עומר --last-name פקליירו
 */
import mongoose from "mongoose";
import { FACLIS_DB_NAME } from "../src/lib/db/config";
import { UserModel } from "../src/lib/db/models/User";

function parseArg(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

async function main() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error("MONGODB_URI חסר");

  const username = parseArg("--username")?.toLowerCase();
  const firstName = parseArg("--first-name")?.trim();
  const lastName = parseArg("--last-name")?.trim();
  if (!username) throw new Error("נדרש --username");
  if (!firstName || !lastName) {
    throw new Error("נדרשים --first-name ו --last-name");
  }

  await mongoose.connect(uri, { dbName: FACLIS_DB_NAME });
  const user = await UserModel.findOne({ username });
  if (!user) throw new Error("משתמש לא נמצא");

  if (!user.firstName) user.firstName = firstName;
  if (!user.lastName) user.lastName = lastName;
  if (user.sessionVersion === undefined || user.sessionVersion === null) {
    user.sessionVersion = 0;
  }
  await user.save();

  console.log(`פרופיל עודכן עבור ${username}`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});