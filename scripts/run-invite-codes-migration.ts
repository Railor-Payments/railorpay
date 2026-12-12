// Script to run invite codes migration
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
    console.log("🚀 Running migration: create_invite_codes_table.sql");
    console.log("This will create the invite_codes table and enum type\n");
    
    const migrationSQL = readFileSync(
      resolve(process.cwd(), "migrations/create_invite_codes_table.sql"),
      "utf-8"
    );
    
    await client.query(migrationSQL);
    console.log("✅ Invite codes migration completed successfully!");
    console.log("\nCreated:");
    console.log("  - invite_code_type enum");
    console.log("  - invite_codes table");
    console.log("  - Performance indexes");
  } catch (error: any) {
    console.error("❌ Migration failed:", error.message);
    if (error.detail) {
      console.error("Details:", error.detail);
    }
    if (error.code === "42P07") {
      console.error("\n⚠️  Note: Enum type or table may already exist. This is safe to ignore.");
    }
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
