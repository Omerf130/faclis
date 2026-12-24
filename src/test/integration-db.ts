import mongoose from "mongoose";
import { FACLIS_TEST_DB_NAME, getTestMongoUri } from "@/lib/db/config";

export async function connectIntegrationDatabase(): Promise<typeof mongoose> {
  const uri = getTestMongoUri();
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  const conn = await mongoose.connect(uri, { dbName: FACLIS_TEST_DB_NAME });
  const dbName = mongoose.connection.db?.databaseName;
  if (dbName !== FACLIS_TEST_DB_NAME) {
    throw new Error(
      `Refusing integration tests: connected to "${dbName}", expected "${FACLIS_TEST_DB_NAME}".`,
    );
  }
  return conn;
}

export async function disconnectIntegrationDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}