// Script to run database migrations
import { config } from "dotenv";
import { resolve } from "path";
import { readFileSync } from "fs";
import pkg from "pg";
const { Pool } = pkg;

// Load .env from project root
config({ path: resolve(process.cwd(), ".env") });

if (!process.env.DATABASE_URL) {
  console.error("\n❌ ERROR: DATABASE_URL is not set!\n");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function runMigration() {
  const client = await pool.connect();
  try {
    // Run premium fields migration
    console.log("Running migration: add_premium_fields.sql");
    const premiumMigrationSQL = readFileSync(
      resolve(process.cwd(), "migrations/add_premium_fields.sql"),
      "utf-8"
    );
    
    await client.query(premiumMigrationSQL);
    console.log("✅ Premium fields migration completed successfully!");

    // Run premium usage tracking migration
    console.log("Running migration: add_premium_usage_tracking.sql");
    const usageMigrationSQL = readFileSync(
      resolve(process.cwd(), "migrations/add_premium_usage_tracking.sql"),
      "utf-8"
    );
    
    await client.query(usageMigrationSQL);
    console.log("✅ Premium usage tracking migration completed successfully!");

    const claimsMigrationSQL = readFileSync(
      resolve(process.cwd(), "migrations/add_payment_transfer_claims.sql"),
      "utf-8"
    );
    await client.query(claimsMigrationSQL);
    console.log("Payment transfer claims migration completed.");
  } catch (error) {
    console.error("❌ Migration failed:", error);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();

