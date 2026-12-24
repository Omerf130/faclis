import mongoose from "mongoose";
import {
  ConfigError,
  getActiveDbName,
  getMongoUriForRuntime,
} from "@/lib/db/config";

declare global {
  var mongooseCache: {
    conn: typeof mongoose | null;
    promise: Promise<typeof mongoose> | null;
  };
}

const cache = global.mongooseCache ?? { conn: null, promise: null };
global.mongooseCache = cache;

export class DatabaseConnectionError extends Error {
  readonly code = "DB_CONNECTION_ERROR";
  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = "DatabaseConnectionError";
    if (cause instanceof Error) this.cause = cause;
  }
}

export async function connectDatabase(): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;

  let uri: string;
  try {
    uri = getMongoUriForRuntime();
  } catch (e) {
    throw e instanceof ConfigError
      ? e
      : new DatabaseConnectionError("תצורת מסד נתונים לא תקינה");
  }

  if (!cache.promise) {
    cache.promise = mongoose
      .connect(uri, {
        dbName: getActiveDbName(),
        maxPoolSize: 10,
      })
      .then((m) => m);
  }

  try {
    cache.conn = await cache.promise;
  } catch (err) {
    cache.promise = null;
    throw new DatabaseConnectionError(
      "לא ניתן להתחבר ל-MongoDB. בדקו את MONGODB_URI ואת הגישה לרשת.",
      err,
    );
  }

  return cache.conn;
}