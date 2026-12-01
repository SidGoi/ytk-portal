import dns from "node:dns";
import mongoose from "mongoose";

const MONGODB_URI = process.env.MONGODB_URI!;

if (!MONGODB_URI) {
  throw new Error(
    "Please define the MONGODB_URI environment variable inside .env.local"
  );
}

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore if unsupported by runtime
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  resolvedUri?: string | null;
}

const globalWithMongoose = global as typeof globalThis & {
  mongoose?: MongooseCache;
};

let cached = globalWithMongoose.mongoose;
if (!cached) {
  cached = globalWithMongoose.mongoose = {
    conn: null,
    promise: null,
    resolvedUri: null,
  };
}

const CONNECT_OPTIONS: mongoose.ConnectOptions = {
  bufferCommands: false,
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 7000,
  connectTimeoutMS: 7000,
  socketTimeoutMS: 45000,
  family: 4,
};

const PUBLIC_DNS_SERVERS = ["8.8.8.8", "1.1.1.1", "8.8.4.4"];

function isDnsOrNetworkError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return /querySrv|ECONNREFUSED|EREFUSED|ETIMEDOUT|ECONNRESET|EAI_AGAIN|ENOTFOUND|ESERVFAIL|MongoServerSelectionError|MongoNetworkTimeoutError/i.test(
    msg
  );
}

function applyPublicDnsFallback() {
  try {
    dns.setServers(PUBLIC_DNS_SERVERS);
  } catch {
    // Ignore if setting DNS servers is restricted
  }
}

/**
 * Resolves a `mongodb+srv://` URI to a direct `mongodb://host1,host2,...` URI
 * using public DNS resolvers when local/hotspot router DNS blocks SRV lookups.
 */
async function resolveSrvFallbackUri(uri: string): Promise<string | null> {
  if (!uri.startsWith("mongodb+srv://")) return null;
  try {
    const parsed = new URL(uri);
    const resolver = new dns.promises.Resolver();
    resolver.setServers(PUBLIC_DNS_SERVERS);

    const srvRecords = await resolver.resolveSrv(`_mongodb._tcp.${parsed.hostname}`);
    if (!srvRecords || srvRecords.length === 0) return null;

    const hosts = srvRecords
      .sort((a, b) => (a.priority - b.priority) || a.name.localeCompare(b.name))
      .map((rec) => `${rec.name.replace(/\.$/, "")}:${rec.port || 27017}`)
      .join(",");

    const mergedParams = new URLSearchParams();
    try {
      const txtRecords = await resolver.resolveTxt(parsed.hostname);
      for (const chunks of txtRecords) {
        const joined = chunks.join("");
        const txtParams = new URLSearchParams(joined);
        txtParams.forEach((value, key) => {
          if (!mergedParams.has(key)) mergedParams.set(key, value);
        });
      }
    } catch {
      // TXT record is optional
    }

    parsed.searchParams.forEach((value, key) => {
      mergedParams.set(key, value);
    });

    if (!mergedParams.has("tls") && !mergedParams.has("ssl")) {
      mergedParams.set("tls", "true");
    }

    const authPart = parsed.username
      ? `${parsed.username}${parsed.password ? `:${parsed.password}` : ""}@`
      : "";
    const pathname = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : "/";
    const qs = mergedParams.toString();

    return `mongodb://${authPart}${hosts}${pathname}${qs ? `?${qs}` : ""}`;
  } catch (err) {
    console.warn("MongoDB SRV fallback resolution warning:", err);
    return null;
  }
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
      const primaryUri = cached!.resolvedUri || MONGODB_URI;
      try {
        return await mongoose.connect(primaryUri, CONNECT_OPTIONS);
      } catch (err) {
        if (!isDnsOrNetworkError(err)) {
          throw err;
        }

        // Switch to reliable public DNS and retry, resolving SRV directly if needed
        applyPublicDnsFallback();
        const fallbackUri = await resolveSrvFallbackUri(MONGODB_URI);
        if (fallbackUri) {
          cached!.resolvedUri = fallbackUri;
          try {
            return await mongoose.connect(fallbackUri, CONNECT_OPTIONS);
          } catch (fallbackErr) {
            cached!.resolvedUri = null;
            throw fallbackErr;
          }
        }
        return await mongoose.connect(MONGODB_URI, CONNECT_OPTIONS);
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
