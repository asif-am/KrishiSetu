import mongoose from 'mongoose';

let connected = false;

/** True when Mongoose holds an open connection. */
export function isDbConnected(): boolean {
  return connected && mongoose.connection.readyState === 1;
}

/**
 * Connect at startup. MongoDB is the only data store, so a missing URI or an
 * unreachable server stops the API with a clear message.
 */
export async function connectDB(): Promise<void> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error(
      'MONGODB_URI is not set. MongoDB is the only data store. Add MONGODB_URI to .env, for example mongodb://127.0.0.1:27017/harvesta',
    );
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: Number(process.env.DB_CONNECT_TIMEOUT_MS ?? 5000),
      maxPoolSize: Number(process.env.DB_POOL_SIZE ?? 10),
    });
    connected = true;
    console.log(`[DB] MongoDB connected: ${mongoose.connection.name}`);
  } catch (error) {
    connected = false;
    throw new Error(
      `Cannot connect to MongoDB (MONGODB_URI). Start the server or fix the URI. Cause: ${(error as Error).message}`,
    );
  }
}

/**
 * Builds the model indexes after the connection is open. Mongo does this in
 * the background by default, but an explicit call makes the promise clear and
 * still works when autoIndex is turned off in production. Runs are cheap when
 * the indexes already exist.
 */
export async function ensureDbIndexes(): Promise<void> {
  const models = Object.values(mongoose.models);
  if (models.length === 0) return;
  const results = await Promise.allSettled(models.map((model) => model.createIndexes()));
  const failed = results.filter((r) => r.status === 'rejected').length;
  if (failed > 0) console.warn(`[DB] ${failed} of ${models.length} model index builds failed.`);
}

export async function closeDB(): Promise<void> {
  connected = false;
  await mongoose.disconnect().catch(() => undefined);
}

/** Cached health probe, so /health does not ping Mongo on every hit. */
let lastCheck = 0;
let lastStatus = false;

export async function dbStatus(): Promise<boolean> {
  if (Date.now() - lastCheck < 30_000) return lastStatus;
  lastCheck = Date.now();
  lastStatus = isDbConnected();
  if (lastStatus && mongoose.connection.db) {
    try {
      await mongoose.connection.db.admin().ping();
    } catch {
      lastStatus = false;
    }
  }
  return lastStatus;
}
