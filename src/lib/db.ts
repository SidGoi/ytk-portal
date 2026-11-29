import mongoose from "mongoose";

const MONGODB_URI = process.env.MONGODB_URI!;

if (!MONGODB_URI) {
  throw new Error("Please define the MONGODB_URI environment variable inside .env.local");
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

const globalWithMongoose = global as typeof globalThis & {
  mongoose?: MongooseCache;
};

let cached = globalWithMongoose.mongoose;
if (!cached) {
  cached = globalWithMongoose.mongoose = { conn: null, promise: null };
}

const CONNECT_OPTIONS: mongoose.ConnectOptions = {
  bufferCommands: false,
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 12000,
  connectTimeoutMS: 12000,
  socketTimeoutMS: 45000,
  family: 4,
};

function isTransientNetworkError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return /ETIMEDOUT|ECONNRESET|EAI_AGAIN|MongoServerSelectionError|MongoNetworkTimeoutError/i.test(
    msg
  );
}

export async function connectDB() {
  if (cached!.conn && mongoose.connection.readyState === 1) {
    return cached!.conn;
  }

  // Drop stale cache if underlying socket disconnected
  if (mongoose.connection.readyState === 0 || mongoose.connection.readyState === 3) {
    cached!.conn = null;
    cached!.promise = null;
  }

  if (!cached!.promise) {
    cached!.promise = (async () => {
      try {
        return await mongoose.connect(MONGODB_URI, CONNECT_OPTIONS);
      } catch (err) {
        if (isTransientNetworkError(err)) {
          // One clean retry on transient Atlas timeout
          return await mongoose.connect(MONGODB_URI, CONNECT_OPTIONS);
        }
        throw err;
      }
    })().catch((err) => {
      cached!.promise = null;
      cached!.conn = null;
      throw err;
    });
  }

  cached!.conn = await cached!.promise;
  return cached!.conn;
}
