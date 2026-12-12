// Load environment variables if not already loaded
import { config } from "dotenv";
import { resolve } from "path";

// Use the working directory as the project root so the path resolution
// works in both dev (ESM) and the bundled production build (CJS) where
// import.meta.url is unavailable.
const projectRoot = process.cwd();

// Load .env from project root
config({ path: resolve(projectRoot, ".env") });

import { drizzle } from "drizzle-orm/node-postgres";
import pkg from "pg";
const { Pool } = pkg;
import * as schema from "../shared/schema.js";

// DATABASE_URL is REQUIRED - fail fast if missing
if (!process.env.DATABASE_URL) {
  console.error("\n❌ ERROR: DATABASE_URL is missing or unreachable. Railor Pay cannot start.\n");
  console.error("Make sure you have a .env file in the project root with:");
  console.error("DATABASE_URL=postgresql://user:password@host:port/database\n");
  throw new Error("DATABASE_URL is required. Railor Pay cannot start without a database connection.");
}

// Create database connection pool
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Connection pool configuration - optimized for performance
  max: 30, // Increased from 20 - Maximum number of clients in the pool
  min: 5, // Minimum number of clients to keep in pool (reduces connection overhead)
  idleTimeoutMillis: 30000, // 30s - Close idle clients after 30 seconds
  connectionTimeoutMillis: 30000, // 30s - Allow more time for remote database connections (e.g., Neon)
  // Keep connections alive
  keepAlive: true,
  keepAliveInitialDelayMillis: 0, // Start keepalive immediately
  // Statement timeout (set per connection)
  statement_timeout: 30000, // 30 seconds for query execution
});

// Set up pool event handlers
// Set statement timeout on connection (30 seconds for query execution)
pool.on("connect", async (client) => {
  await client.query("SET statement_timeout = 30000"); // 30 seconds
});

// Handle pool errors gracefully
pool.on("error", (err) => {
  console.error("Unexpected error on idle database client:", err);
  // Don't exit the process, just log the error
  // The pool will handle reconnection automatically
});

// Handle connection events
pool.on("acquire", () => {
  // Client acquired from pool
});

pool.on("remove", () => {
  // Client removed from pool
});

// Create db instance
export const db = drizzle(pool, { schema });
export { pool };

// Helper function to get db instance (always available now)
export function requireDb() {
  return db;
}
