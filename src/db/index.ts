import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "./schema";

// WebSocket constructor is required for Neon Pool in Node.js runtimes
neonConfig.webSocketConstructor = ws;

export type AppDb = NeonDatabase<typeof schema>;

let globalPool: Pool | undefined;
let globalDb: NeonDatabase<typeof schema> | undefined;

export function getDb(): AppDb {
  if (globalDb) return globalDb;

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured. Copy .env.example to .env and set DATABASE_URL.");
  }

  globalPool = new Pool({ connectionString: url });
  globalDb = drizzle({ client: globalPool, schema });
  return globalDb;
}

/**
 * Compute city center from the average lat/lng of restaurants in that city.
 * Exported here for convenience; services accept `db` injection for testing.
 */
export async function closeDbPool(): Promise<void> {
  if (globalPool) {
    await globalPool.end();
    globalPool = undefined;
    globalDb = undefined;
  }
}

export { schema };
