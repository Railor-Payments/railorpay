// Script to run address fields migration for merchant_profiles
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
    console.log("🚀 Running migration: add_address_fields_to_merchant_profiles.sql");
    console.log("This will add address fields to merchant_profiles table\n");
    
    const migrationSQL = readFileSync(
      resolve(process.cwd(), "migrations/add_address_fields_to_merchant_profiles.sql"),
      "utf-8"
    );
    
    await client.query(migrationSQL);
    console.log("✅ Address fields migration completed successfully!");
    console.log("\nAdded columns:");
    console.log("  - address_line1");
    console.log("  - address_line2");
    console.log("  - city");
    console.log("  - state");
    console.log("  - postal_code");
  } catch (error: any) {
    console.error("❌ Migration failed:", error.message);
    if (error.detail) {
      console.error("Details:", error.detail);
    }
    if (error.code === "42701") {
      console.error("\n⚠️  Note: Some columns may already exist. This is safe to ignore.");
    }
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
