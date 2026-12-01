import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "./schema";

// Node runtime: use the ws package for Neon's WebSocket connection (Neon's recommended setup).
neonConfig.webSocketConstructor = ws;

declare global {
  var __bmsPool: Pool | undefined;
}

// One pool per server instance; the WebSocket driver supports real transactions.
const pool = globalThis.__bmsPool ?? new Pool({ connectionString: process.env.DATABASE_URL });
if (process.env.NODE_ENV !== "production") globalThis.__bmsPool = pool;

export const db = drizzle({ client: pool, schema });
export { schema };
