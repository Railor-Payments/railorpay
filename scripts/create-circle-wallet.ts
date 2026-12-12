/**
 * Helper script to create Circle Wallet and get Wallet ID
 * 
 * This script helps you:
 * 1. Register your Entity Secret (if not already registered)
 * 2. Create a Wallet Set
 * 3. Create a Wallet
 * 4. Get the Wallet ID
 * 
 * Prerequisites:
 * 1. CIRCLE_API_KEY in .env
 * 2. CIRCLE_ENTITY_SECRET in .env (generate using: npm run circle:generate-secret)
 * 
 * Usage:
 *   npx tsx scripts/create-circle-wallet.ts
 */

import { config } from "dotenv";
import { resolve } from "path";
import axios from "axios";

// Load .env file
const projectRoot = process.cwd();
config({ path: resolve(projectRoot, ".env") });

// Determine API base URL based on API key format or environment
// TEST_API_KEY means sandbox, LIVE_API_KEY means production
const getCircleApiBaseUrl = (apiKey: string): string => {
  if (apiKey.startsWith("LIVE_API_KEY:")) {
    return "https://api.circle.com";
  }
  // Default to sandbox for TEST_API_KEY or if CIRCLE_API_ENV is set
  if (process.env.CIRCLE_API_ENV === "production") {
    return "https://api.circle.com";
  }
  return "https://api-sandbox.circle.com";
};

const CIRCLE_API_BASE_URL = getCircleApiBaseUrl(process.env.CIRCLE_API_KEY || "");

async function main() {
  console.log("\n💼 Circle Wallet Creator\n");
  
  // Check for API key
  const apiKey = process.env.CIRCLE_API_KEY;
  if (!apiKey) {
    console.error("❌ Error: CIRCLE_API_KEY is not set in your .env file.\n");
    console.log("Please add your Circle API key to .env:");
    console.log("  CIRCLE_API_KEY=your_api_key_here\n");
    process.exit(1);
  }

  // Check for Entity Secret
  const entitySecret = process.env.CIRCLE_ENTITY_SECRET;
  if (!entitySecret) {
    console.error("❌ Error: CIRCLE_ENTITY_SECRET is not set in your .env file.\n");
    console.log("Please generate it first:");
    console.log("  npm run circle:generate-secret\n");
    process.exit(1);
  }

  console.log("✅ Found CIRCLE_API_KEY");
  console.log("✅ Found CIRCLE_ENTITY_SECRET\n");

  try {
    // Import Circle SDK
    const circleSDK = await import("@circle-fin/developer-controlled-wallets");
    const { 
      generateEntitySecretCiphertext,
      registerEntitySecretCiphertext,
      initiateDeveloperControlledWalletsClient
    } = circleSDK;

    // Step 1: Register Entity Secret (if not already registered)
    console.log("📝 Step 1: Registering Entity Secret...");
    try {
      // Use current directory path (not file path) for recovery file
      const recoveryDir = process.cwd();
      await registerEntitySecretCiphertext({
        apiKey,
        entitySecret,
        recoveryFileDownloadPath: recoveryDir,
      });
      console.log("✅ Entity Secret registered");
      console.log(`   💾 Recovery file saved to: ${recoveryDir}/circle-recovery.json\n`);
    } catch (error: any) {
      const errorMsg = error.message || String(error);
      if (errorMsg.includes("already registered") || error.response?.status === 409 || errorMsg.includes("409")) {
        console.log("ℹ️  Entity Secret already registered (skipping)\n");
      } else if (errorMsg.includes("Invalid Directory") || errorMsg.includes("directory") || errorMsg.includes("ENOENT")) {
        // Try without recovery file path if directory issue
        console.log("⚠️  Warning: Could not save recovery file, trying without it...\n");
        try {
          await registerEntitySecretCiphertext({
            apiKey,
            entitySecret,
          });
          console.log("✅ Entity Secret registered (recovery file skipped)\n");
        } catch (retryError: any) {
          const retryMsg = retryError.message || String(retryError);
          if (retryMsg.includes("already registered") || retryError.response?.status === 409) {
            console.log("ℹ️  Entity Secret already registered (skipping)\n");
          } else {
            // If registration fails, continue anyway - it might already be registered
            console.log("⚠️  Could not register Entity Secret, but continuing (may already be registered)\n");
          }
        }
      } else {
        // If it's another error, log it but continue - entity secret might already be registered
        console.log(`⚠️  Registration warning: ${errorMsg}`);
        console.log("   Continuing anyway (entity secret may already be registered)...\n");
      }
    }

    // Step 2: Generate Entity Secret Ciphertext
    console.log("🔐 Step 2: Generating Entity Secret Ciphertext...");
    const entitySecretCiphertext = await generateEntitySecretCiphertext({
      apiKey,
      entitySecret,
    });
    console.log("✅ Entity Secret Ciphertext generated\n");

    // Step 3: Initialize Circle Client
    console.log("🔌 Step 3: Initializing Circle Client...");
    const client = await initiateDeveloperControlledWalletsClient({
      apiKey,
      entitySecret,
    });
    console.log("✅ Circle Client initialized\n");
    
    // Debug: Log client structure to understand available methods
    // console.log("Client methods:", Object.getOwnPropertyNames(client).filter(p => typeof client[p] === 'function'));

    // Step 4: Create Wallet Set using SDK client
    console.log("📦 Step 4: Creating Wallet Set...");
    const walletSetResponse = await client.createWalletSet({
      entitySecretCiphertext,
    });
    
    const walletSetId = walletSetResponse.data?.walletSet?.id || walletSetResponse.data?.data?.walletSet?.id;
    if (!walletSetId) {
      throw new Error("Failed to create wallet set - no walletSetId in response");
    }
    
    console.log("✅ Wallet Set created!");
    console.log(`   Wallet Set ID: ${walletSetId}\n`);
    
    // Step 5: Create Wallet
    // Note: We'll try the API, but if it fails, the wallet set ID is what you need
    console.log("💼 Step 5: Creating Wallet...");
    
    // Generate a new ciphertext for the wallet creation (required for each request)
    const walletEntitySecretCiphertext = await generateEntitySecretCiphertext({
      apiKey,
      entitySecret,
    });

    // Determine API base URL - check if API key indicates production
    const isProduction = apiKey.startsWith("LIVE_API_KEY:");
    const apiBaseUrl = isProduction 
      ? "https://api.circle.com" 
      : "https://api-sandbox.circle.com";
    
    console.log(`   Using API endpoint: ${apiBaseUrl}`);
    
    // Try w3s endpoint first (since wallet set uses it)
    let walletResponse: any;
    try {
      walletResponse = await axios.post(
        `${apiBaseUrl}/v1/w3s/developer/wallets`,
        {
          entitySecretCiphertext: walletEntitySecretCiphertext,
          walletSetId,
          blockchains: ["ETH-SEPOLIA", "BASE-SEPOLIA"], // Add chains you need
          accountType: "EOA", // or "SCA" for Smart Contract Account
          count: 1,
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
        }
      );
    } catch (w3sError: any) {
      // If w3s fails, try the non-w3s endpoint
      if (w3sError.response?.status === 401 || w3sError.response?.status === 404) {
        console.log("   Trying alternative endpoint...");
        try {
          walletResponse = await axios.post(
            `${apiBaseUrl}/v1/developer/wallets`,
            {
              entitySecretCiphertext: walletEntitySecretCiphertext,
              walletSetId,
              blockchains: ["ETH-SEPOLIA", "BASE-SEPOLIA"],
              accountType: "EOA",
              count: 1,
            },
            {
              headers: {
                Authorization: `Bearer ${apiKey}`,
                "Content-Type": "application/json",
              },
            }
          );
        } catch (altError: any) {
          // If both endpoints fail, provide manual instructions
          console.log("\n⚠️  Could not create wallet via API, but you have the Wallet Set ID!");
          console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
          console.log("📋 Manual Wallet Creation Instructions:");
          console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
          console.log("You can create a wallet using one of these methods:\n");
          console.log("1. Circle Developer Console:");
          console.log("   - Go to: https://developers.circle.com");
          console.log("   - Navigate to Wallets section");
          console.log(`   - Use Wallet Set ID: ${walletSetId}\n`);
          console.log("2. Using cURL (you'll need to generate entitySecretCiphertext first):");
          console.log(`   curl -X POST ${apiBaseUrl}/v1/w3s/developer/wallets \\`);
          console.log(`     -H "Authorization: Bearer ${apiKey.substring(0, 20)}..." \\`);
          console.log(`     -H "Content-Type: application/json" \\`);
          console.log(`     -d '{"walletSetId": "${walletSetId}", "blockchains": ["ETH-SEPOLIA"], "accountType": "EOA", "count": 1}'\n`);
          console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
          console.log("✅ Your Wallet Set ID (save this!):");
          console.log(`   CIRCLE_WALLET_SET_ID=${walletSetId}\n`);
          console.log("💡 You can use CIRCLE_WALLET_SET_ID instead of CIRCLE_WALLET_ID in your .env file!\n");
          process.exit(0);
        }
      } else {
        throw w3sError;
      }
    }

    // Handle different response structures
    const wallet = walletResponse.data?.data?.wallet || walletResponse.data?.wallet;
    const wallets = walletResponse.data?.data?.wallets || walletResponse.data?.wallets;
    
    const walletId = wallet?.id || (wallets && wallets.length > 0 ? wallets[0].id : null);
    
    if (!walletId) {
      throw new Error("Failed to create wallet - no walletId in response. Response: " + JSON.stringify(walletResponse.data, null, 2));
    }
    
    const finalWallet = wallet || (wallets && wallets[0]);

    console.log("✅ Wallet created!\n");
    
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("🎉 Success! Add these to your .env file:");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
    console.log(`CIRCLE_WALLET_ID=${walletId}`);
    console.log(`# Or use Wallet Set ID instead:`);
    console.log(`# CIRCLE_WALLET_SET_ID=${walletSetId}\n`);
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

    // Display wallet details
    if (finalWallet) {
      console.log("Wallet Details:");
      console.log(`  ID: ${finalWallet.id}`);
      console.log(`  State: ${finalWallet.state || "N/A"}`);
      console.log(`  Wallet Set ID: ${finalWallet.walletSetId || walletSetId}`);
      if (finalWallet.addresses) {
        console.log("  Addresses:");
        Object.entries(finalWallet.addresses).forEach(([chain, address]) => {
          console.log(`    ${chain}: ${address}`);
        });
      }
      console.log();
    }

  } catch (error: any) {
    console.error("\n❌ Error creating wallet:", error.message || error);
    
    if (error.response) {
      console.error("\nAPI Error Details:");
      console.error(`  Status: ${error.response.status}`);
      console.error(`  Message: ${JSON.stringify(error.response.data, null, 2)}`);
    }
    
    console.error("\nTroubleshooting:");
    console.error("1. Make sure your CIRCLE_API_KEY is valid");
    console.error("2. Make sure your CIRCLE_ENTITY_SECRET is correct");
    console.error("3. Check Circle's API status: https://status.circle.com");
    console.error("4. For testnet, make sure CIRCLE_API_ENV is not set to 'production'\n");
    
    process.exit(1);
  }
}

main().catch(console.error);
