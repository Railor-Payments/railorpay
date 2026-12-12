// Script to verify platform fee migration
import { config } from "dotenv";
import { resolve } from "path";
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

async function verifyMigration() {
  const client = await pool.connect();
  try {
    const result = await client.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'payments' 
      AND column_name IN ('platform_fee', 'net_merchant_amount', 'platform_fee_wallet')
      ORDER BY column_name
    `);
    
    console.log("\n✅ Platform fee columns found:");
    if (result.rows.length === 0) {
      console.log("❌ No platform fee columns found!");
      process.exit(1);
    }
    
    result.rows.forEach((row) => {
      console.log(`   - ${row.column_name}: ${row.data_type}`);
    });
    
    if (result.rows.length === 3) {
      console.log("\n✅ All 3 platform fee columns are present!");
    } else {
      console.log(`\n⚠️  Expected 3 columns, found ${result.rows.length}`);
    }
  } catch (error) {
    console.error("❌ Verification failed:", error);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

verifyMigration();
