/**
 * Fix Premium Status Script (Using node-postgres + drizzle pattern)
 * Run with: npx tsx scripts/fix-premium-status.ts
 */

// Load environment variables first
import { config } from "dotenv";
import { resolve } from "path";

const projectRoot = process.cwd();
config({ path: resolve(projectRoot, ".env") });

import pkg from "pg";
const { Pool } = pkg;

async function main() {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
        console.error('❌ DATABASE_URL not set');
        console.error('Please ensure your .env file has DATABASE_URL configured');
        process.exit(1);
    }

    console.log('🔍 Connecting to database...');

    const pool = new Pool({
        connectionString: databaseUrl,
        max: 5,
        connectionTimeoutMillis: 30000,
    });

    try {
        // The wallet address from the screenshot (partial)
        const walletAddressPrefix = '0x9970c11e02324692f631da7';

        console.log(`🔍 Looking for merchants with wallet starting with: ${walletAddressPrefix}...`);

        // Get all merchants
        const merchantsResult = await pool.query('SELECT * FROM merchants');
        const allMerchants = merchantsResult.rows;
        console.log(`Found ${allMerchants.length} total merchants`);

        // Find the matching merchant
        const matchingMerchant = allMerchants.find((m: any) =>
            m.wallet_address?.toLowerCase().startsWith(walletAddressPrefix.toLowerCase())
        );

        if (!matchingMerchant) {
            console.error('❌ Merchant not found with that wallet address!');
            console.log('Available merchants:');
            for (const m of allMerchants) {
                console.log(`  - ${m.id}: ${m.name} (wallet: ${m.wallet_address?.slice(0, 30)}...)`);
            }
            await pool.end();
            process.exit(1);
        }

        console.log(`\n✅ Found merchant: ${matchingMerchant.name} (${matchingMerchant.id})`);
        console.log(`   Wallet: ${matchingMerchant.wallet_address}`);
        console.log(`   Current is_premium: ${matchingMerchant.is_premium}`);
        console.log(`   Current premium_status: ${matchingMerchant.premium_status}`);
        console.log(`   Current premium_plan: ${matchingMerchant.premium_plan}`);
        console.log(`   Current premium_expires_at: ${matchingMerchant.premium_expires_at}`);

        // Check for subscriptions
        const subscriptionsResult = await pool.query(
            'SELECT * FROM subscriptions WHERE merchant_id = $1',
            [matchingMerchant.id]
        );
        const merchantSubscriptions = subscriptionsResult.rows;

        console.log(`\n📋 Found ${merchantSubscriptions.length} subscription(s):`);
        for (const sub of merchantSubscriptions) {
            console.log(`   - ${sub.id}: ${sub.amount} ${sub.currency}, status: ${sub.status}, next billing: ${sub.next_billing_at}`);
        }

        // If not premium, activate it now
        if (!matchingMerchant.is_premium || matchingMerchant.premium_status !== 'active') {
            console.log('\n🚀 Activating premium...');

            const now = new Date();
            const expiresAt = new Date(now);
            expiresAt.setMonth(expiresAt.getMonth() + 1); // 30 days from now

            const latestSubscription = merchantSubscriptions.find((s: any) => s.status === 'active');

            await pool.query(`
        UPDATE merchants SET
          is_premium = true,
          premium_status = 'active',
          premium_plan = 'premium',
          premium_started_at = $1,
          premium_expires_at = $2,
          premium_subscription_id = $3,
          premium_last_verified_at = $4,
          email_enabled = true,
          email_plan_limit = 5
        WHERE id = $5
      `, [now, expiresAt, latestSubscription?.id || null, now, matchingMerchant.id]);

            console.log(`✅ Premium activated! Expires at: ${expiresAt.toISOString()}`);

            // Verify the update
            const verifyResult = await pool.query(
                'SELECT * FROM merchants WHERE id = $1',
                [matchingMerchant.id]
            );
            const updatedMerchant = verifyResult.rows[0];

            console.log('\n📊 Updated merchant status:');
            console.log(`   is_premium: ${updatedMerchant.is_premium}`);
            console.log(`   premium_status: ${updatedMerchant.premium_status}`);
            console.log(`   premium_plan: ${updatedMerchant.premium_plan}`);
            console.log(`   premium_expires_at: ${updatedMerchant.premium_expires_at}`);
        } else {
            console.log('\n✅ Merchant already has premium active!');
        }

        console.log('\n✨ Done! Please refresh the dashboard to see the changes.');
        await pool.end();
        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error);
        await pool.end();
        process.exit(1);
    }
}

main();
