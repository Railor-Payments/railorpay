/**
 * Helper script to generate Circle Entity Secret
 * 
 * This script helps you generate a Circle Entity Secret for use with Circle Wallets.
 * 
 * Prerequisites:
 * 1. Install @circle-fin/developer-controlled-wallets:
 *    npm install @circle-fin/developer-controlled-wallets
 * 
 * 2. Have your CIRCLE_API_KEY ready
 * 
 * Usage:
 *   npx tsx scripts/generate-circle-entity-secret.ts
 */

import { config } from "dotenv";
import { resolve } from "path";

// Load .env file
const projectRoot = process.cwd();
config({ path: resolve(projectRoot, ".env") });

async function main() {
  console.log("\n🔐 Circle Entity Secret Generator\n");
  
  // Check if the SDK is installed
  let generateEntitySecret: any;
  let registerEntitySecretCiphertext: any;
  
  try {
    const sdk = await import("@circle-fin/developer-controlled-wallets");
    generateEntitySecret = sdk.generateEntitySecret;
    registerEntitySecretCiphertext = sdk.registerEntitySecretCiphertext;
  } catch (error) {
    console.error("❌ Error: @circle-fin/developer-controlled-wallets is not installed.\n");
    console.log("Please install it first:");
    console.log("  npm install @circle-fin/developer-controlled-wallets\n");
    process.exit(1);
  }

  // Check for API key
  const apiKey = process.env.CIRCLE_API_KEY;
  if (!apiKey) {
    console.error("❌ Error: CIRCLE_API_KEY is not set in your .env file.\n");
    console.log("Please add your Circle API key to .env:");
    console.log("  CIRCLE_API_KEY=your_api_key_here\n");
    process.exit(1);
  }

  console.log("✅ Found CIRCLE_API_KEY\n");

  try {
    // Generate Entity Secret
    console.log("📝 Generating Entity Secret...");
    const entitySecret = generateEntitySecret();
    console.log("✅ Entity Secret generated!\n");
    
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("⚠️  IMPORTANT: Save this Entity Secret securely!");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
    console.log("CIRCLE_ENTITY_SECRET=" + entitySecret + "\n");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

    // Ask if user wants to register it
    console.log("Next steps:");
    console.log("1. Add the Entity Secret above to your .env file");
    console.log("2. Register it with Circle using Circle's API or SDK");
    console.log("3. Create a wallet set and wallet to get WALLET_ID\n");
    
    console.log("To register the Entity Secret, you can use Circle's API:");
    console.log("  POST https://api.circle.com/v1/w3s/developer/entity");
    console.log("  Headers: Authorization: Bearer YOUR_API_KEY");
    console.log("  Body: { entitySecretCiphertext: <encrypted_secret> }\n");
    
    console.log("Or use the SDK:");
    console.log("  import { registerEntitySecretCiphertext } from '@circle-fin/developer-controlled-wallets';");
    console.log("  await registerEntitySecretCiphertext({");
    console.log("    apiKey: 'YOUR_API_KEY',");
    console.log("    entitySecret: entitySecret,");
    console.log("    recoveryFileDownloadPath: './circle-recovery.json'");
    console.log("  });\n");

  } catch (error) {
    console.error("❌ Error generating Entity Secret:", error);
    process.exit(1);
  }
}

main().catch(console.error);
