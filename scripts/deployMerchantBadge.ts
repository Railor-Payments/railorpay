/**
 * Deploy MerchantBadge contract using ethers.js
 * Run: npx tsx scripts/deployMerchantBadge.ts
 */

import { ethers } from "ethers";
import * as fs from "fs";
import * as path from "path";
import { config } from "dotenv";

// Load environment variables
config();

// ARC Testnet configuration
const ARC_TESTNET_RPC = "https://rpc.testnet.arc.network";
const ARC_CHAIN_ID = 5042002;

// Contract constructor parameters
const CONTRACT_NAME = "ARC Verified Merchant";
const CONTRACT_SYMBOL = "ARCMB";
const BASE_TOKEN_URI = "ipfs://bafkreia4yiobvbpcg7tqoe4tybesotpbryyquwumtpefnjbgy2w4kntbhi/";

async function main() {
    console.log("🚀 Deploying MerchantBadge contract to ARC Testnet...\n");

    // Get private key from environment
    const privateKey = process.env.PRIVATE_KEY;
    if (!privateKey) {
        console.error("❌ PRIVATE_KEY not found in environment variables");
        process.exit(1);
    }

    // Setup provider and wallet
    const provider = new ethers.JsonRpcProvider(ARC_TESTNET_RPC, ARC_CHAIN_ID);
    const wallet = new ethers.Wallet(privateKey, provider);

    console.log("📍 Deployer address:", wallet.address);

    // Check balance
    const balance = await provider.getBalance(wallet.address);
    console.log("💰 Balance:", ethers.formatEther(balance), "ETH");

    if (balance === 0n) {
        console.error("❌ Deployer wallet has no funds. Please add testnet ETH.");
        process.exit(1);
    }

    // Load the contract ABI and bytecode from contracts/MerchantBadge.sol
    // We need to compile this or use the existing artifacts
    const abiPath = path.join(__dirname, "..", "contracts", "MerchantBadge.abi.json");

    // Check if we have a compiled bytecode - if not, we need to use hardcoded bytecode
    // from a properly compiled version
    const abi = JSON.parse(fs.readFileSync(abiPath, "utf-8"));

    // This bytecode is from contracts/MerchantBadge.sol which allows self-minting (no onlyOwner on mint)
    // Constructor takes 3 params: name, symbol, baseTokenURI
    // You need to recompile contracts/MerchantBadge.sol to get the correct bytecode
    console.log("⚠️  Please ensure you compile contracts/MerchantBadge.sol (the one with self-minting)");
    console.log("   Run: cd contracts && forge build to get the correct bytecode\n");

    // For now, let's check if there's a pre-compiled bytecode we can use
    const artifactPath = path.join(__dirname, "..", "out", "MerchantBadge.sol", "MerchantBadge.json");

    if (!fs.existsSync(artifactPath)) {
        console.error("❌ Contract artifacts not found at:", artifactPath);
        console.error("   Please run 'forge build' in the contracts directory first");
        process.exit(1);
    }

    const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf-8"));
    const bytecode = artifact.bytecode.object;

    if (!bytecode || bytecode === "0x") {
        console.error("❌ Bytecode is empty. Contract needs to be compiled.");
        process.exit(1);
    }

    console.log("📄 Contract bytecode loaded");
    console.log("📝 Constructor params:");
    console.log("   Name:", CONTRACT_NAME);
    console.log("   Symbol:", CONTRACT_SYMBOL);
    console.log("   Base URI:", BASE_TOKEN_URI);
    console.log("");

    // Create contract factory
    const factory = new ethers.ContractFactory(abi, bytecode, wallet);

    // Deploy
    console.log("🔄 Deploying contract...");
    const contract = await factory.deploy(CONTRACT_NAME, CONTRACT_SYMBOL, BASE_TOKEN_URI);

    console.log("📤 Transaction hash:", contract.deploymentTransaction()?.hash);
    console.log("⏳ Waiting for confirmation...");

    await contract.waitForDeployment();

    const contractAddress = await contract.getAddress();
    console.log("\n✅ MerchantBadge deployed successfully!");
    console.log("📍 Contract address:", contractAddress);
    console.log("");
    console.log("🔧 Update your environment variables:");
    console.log(`   MERCHANT_BADGE_ADDRESS=${contractAddress}`);
    console.log(`   VITE_MERCHANT_BADGE_ADDRESS=${contractAddress}`);
    console.log("");
    console.log("🔗 View on explorer:");
    console.log(`   https://testnet.arcscan.app/address/${contractAddress}`);
}

main().catch((error) => {
    console.error("❌ Deployment failed:", error);
    process.exit(1);
});
