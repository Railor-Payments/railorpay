/**
 * Fix Premium Status Script (ESM version)
 * Run with: node --experimental-specifier-resolution=node --loader ts-node/esm scripts/fix-premium-status.mjs
 * Or simply: node scripts/fix-premium-status.mjs
 */

import 'dotenv/config';
import { neon } from '@neondatabase/serverless';

async function main() {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
        console.error('❌ DATABASE_URL not set');
        process.exit(1);
    }

    console.log('🔍 Connecting to database...');
    const sql = neon(databaseUrl);

    // The wallet address from the screenshot (partial)
    const walletAddressPrefix = '0x9970c11e02324692f631da7';

    console.log(`🔍 Looking for merchants with wallet starting with: ${walletAddressPrefix}...`);

    // Get all merchants
    const allMerchants = await sql`SELECT * FROM merchants`;
    console.log(`Found ${allMerchants.length} total merchants`);

    // Find the matching merchant
    const matchingMerchant = allMerchants.find(m =>
        m.wallet_address?.toLowerCase().startsWith(walletAddressPrefix.toLowerCase())
    );

    if (!matchingMerchant) {
        console.error('❌ Merchant not found with that wallet address!');
        console.log('Available merchants:');
        for (const m of allMerchants) {
            console.log(`  - ${m.id}: ${m.name} (wallet: ${m.wallet_address?.slice(0, 30)}...)`);
        }
        process.exit(1);
    }

    console.log(`\n✅ Found merchant: ${matchingMerchant.name} (${matchingMerchant.id})`);
    console.log(`   Wallet: ${matchingMerchant.wallet_address}`);
    console.log(`   Current is_premium: ${matchingMerchant.is_premium}`);
    console.log(`   Current premium_status: ${matchingMerchant.premium_status}`);
    console.log(`   Current premium_plan: ${matchingMerchant.premium_plan}`);
    console.log(`   Current premium_expires_at: ${matchingMerchant.premium_expires_at}`);

    // Check for subscriptions
    const merchantSubscriptions = await sql`
    SELECT * FROM subscriptions WHERE merchant_id = ${matchingMerchant.id}
  `;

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

        const latestSubscription = merchantSubscriptions.find(s => s.status === 'active');

        await sql`
      UPDATE merchants SET
        is_premium = true,
        premium_status = 'active',
        premium_plan = 'premium',
        premium_started_at = ${now},
        premium_expires_at = ${expiresAt},
        premium_subscription_id = ${latestSubscription?.id || null},
        premium_last_verified_at = ${now},
        email_enabled = true,
        email_plan_limit = 5
      WHERE id = ${matchingMerchant.id}
    `;

        console.log(`✅ Premium activated! Expires at: ${expiresAt.toISOString()}`);

        // Verify the update
        const [updatedMerchant] = await sql`
      SELECT * FROM merchants WHERE id = ${matchingMerchant.id}
    `;

        console.log('\n📊 Updated merchant status:');
        console.log(`   is_premium: ${updatedMerchant.is_premium}`);
        console.log(`   premium_status: ${updatedMerchant.premium_status}`);
        console.log(`   premium_plan: ${updatedMerchant.premium_plan}`);
        console.log(`   premium_expires_at: ${updatedMerchant.premium_expires_at}`);
    } else {
        console.log('\n✅ Merchant already has premium active!');
    }

    console.log('\n✨ Done! Please refresh the dashboard to see the changes.');
    process.exit(0);
}

main().catch((error) => {
    console.error('❌ Error:', error);
    process.exit(1);
});
