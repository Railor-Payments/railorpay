// Script to run subscription authorization migration
import { config } from "dotenv";
import { resolve } from "path";
import { readFileSync } from "fs";
import pkg from "pg";
const { Pool } = pkg;

// Load .env from project root
config({ path: resolve(process.cwd(), ".env") });

if (!process.env.DATABASE_URL) {
  console.error("\n❌ ERROR: DATABASE_URL is not set!\n");
  console.error("Make sure you have a .env file in the project root with:");
  console.error("DATABASE_URL=postgresql://user:password@host:port/database\n");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function runMigration() {
  const client = await pool.connect();
  try {
    console.log("🚀 Running migration: add_subscription_authorization.sql");
    console.log("This will add: customer_wallet, mandate_signature, authorized_amount, last_billed_at\n");

    const migrationSQL = readFileSync(
      resolve(process.cwd(), "migrations/add_subscription_authorization.sql"),
      "utf-8"
    );

    await client.query(migrationSQL);
    console.log("✅ Subscription authorization migration completed successfully!");
    console.log("\nAdded:");
    console.log("  - customer_wallet column");
    console.log("  - mandate_signature column");
    console.log("  - authorized_amount column");
    console.log("  - last_billed_at column");
    console.log("  - Performance indexes");
  } catch (error: any) {
    console.error("❌ Migration failed:", error.message);
    if (error.detail) {
      console.error("Details:", error.detail);
    }
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
