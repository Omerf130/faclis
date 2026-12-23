/**
 * Local provisioning — creates household + user (no default passwords in repo).
 *
 * Usage:
 *   set MONGODB_URI=... & set AUTH_SECRET=... (32+ chars)
 *   npx tsx scripts/provision-household.ts --username myuser --password-stdin
 *
 * Or pass password via env PROVISION_PASSWORD (avoid in shared shells).
 */
import bcrypt from "bcryptjs";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import mongoose from "mongoose";
import { FACLIS_DB_NAME } from "../src/lib/db/config";
import { HouseholdModel } from "../src/lib/db/models/Household";
import { UserModel } from "../src/lib/db/models/User";
import { ensureDefaultCategories } from "../src/lib/categories/ensure-defaults";

function parseArg(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

async function readPassword(): Promise<string> {
  if (process.env.PROVISION_PASSWORD) return process.env.PROVISION_PASSWORD;
  if (process.argv.includes("--password-stdin")) {
    const rl = readline.createInterface({ input, output });
    const pw = await rl.question("סיסמה: ");
    await rl.close();
    return pw;
  }
  throw new Error(
    "ספקו סיסמה עם --password-stdin או משתנה סביבה PROVISION_PASSWORD",
  );
}

async function main() {
  const uri = process.env.MONGODB_URI?.trim();
  const authSecret = process.env.AUTH_SECRET?.trim();
  if (!uri) throw new Error("MONGODB_URI חסר");
  if (!authSecret || authSecret.length < 32) {
    throw new Error("AUTH_SECRET חסר או קצר מדי (32+)");
  }

  const username = (parseArg("--username") ?? parseArg("-u"))?.toLowerCase();
  const firstName = (parseArg("--first-name") ?? "").trim();
  const lastName = (parseArg("--last-name") ?? "").trim();
  const displayName =
    parseArg("--display-name") ??
    ([firstName, lastName].filter(Boolean).join(" ") || "מרחב אישי");
  if (!username || username.length < 3) {
    throw new Error("נדרש --username (לפחות 3 תווים)");
  }

  const password = await readPassword();
  if (password.length < 8) {
    throw new Error("הסיסמה חייבת להכיל לפחות 8 תווים");
  }

  await mongoose.connect(uri, { dbName: FACLIS_DB_NAME });

  const existing = await UserModel.findOne({ username });
  if (existing) {
    throw new Error("שם המשתמש כבר קיים");
  }

  const household = await HouseholdModel.create({ displayName });
  const passwordHash = await bcrypt.hash(password, 12);
  await UserModel.create({
    householdId: household._id,
    username,
    passwordHash,
    firstName,
    lastName,
    sessionVersion: 0,
  });

  await ensureDefaultCategories(String(household._id));

  console.log("החשבון האישי נוצר בהצלחה.");
  console.log(`מזהה משק: ${household._id.toString()}`);
  console.log(`משתמש: ${username}`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});