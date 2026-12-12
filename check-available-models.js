/**
 * Check which Gemini models are available with your API key
 * This helps understand why some models work and others don't
 */

import { GoogleGenerativeAI } from "@google/generative-ai";
import { config } from "dotenv";
import { resolve } from "path";

config({ path: resolve(process.cwd(), ".env") });

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.error("❌ GEMINI_API_KEY not found in .env");
  process.exit(1);
}

console.log("🔍 Checking available Gemini models...\n");
console.log("=" .repeat(60));

const genAI = new GoogleGenerativeAI(apiKey);

// All possible models to test
const allModels = [
  "gemini-1.5-flash",
  "gemini-1.5-pro",
  "gemini-1.5-flash-latest",
  "gemini-1.5-pro-latest",
  "gemini-2.0-flash-exp",
  "gemini-2.5-flash",
  "gemini-2.5-pro",
  "gemini-3-pro",
  "gemini-pro",
  "gemini-pro-vision",
];

async function testModel(modelName) {
  try {
    const model = genAI.getGenerativeModel({ model: modelName });
    // Try a simple test call
    const result = await model.generateContent("test");
    const response = await result.response;
    const text = response.text();
    
    if (text) {
      return { model: modelName, status: "✅ AVAILABLE", error: null };
    }
  } catch (error) {
    const errorMsg = error.message || String(error);
    
    if (errorMsg.includes("404") || errorMsg.includes("not found")) {
      return { model: modelName, status: "❌ NOT FOUND", error: "Model doesn't exist or not accessible" };
    } else if (errorMsg.includes("API_KEY") || errorMsg.includes("API key")) {
      return { model: modelName, status: "❌ API KEY ERROR", error: "Invalid API key" };
    } else if (errorMsg.includes("quota") || errorMsg.includes("rate limit")) {
      return { model: modelName, status: "⚠️  QUOTA ISSUE", error: "Quota/rate limit" };
    } else if (errorMsg.includes("permission") || errorMsg.includes("access")) {
      return { model: modelName, status: "🔒 NO ACCESS", error: "No permission for this model" };
    } else {
      return { model: modelName, status: "❌ ERROR", error: errorMsg.substring(0, 80) };
    }
  }
}

async function checkAllModels() {
  const results = [];
  
  for (const modelName of allModels) {
    process.stdout.write(`Testing ${modelName}... `);
    const result = await testModel(modelName);
    results.push(result);
    console.log(result.status);
    await new Promise(resolve => setTimeout(resolve, 300)); // Rate limit protection
  }
  
  console.log("\n" + "=".repeat(60));
  console.log("📊 SUMMARY\n");
  
  const available = results.filter(r => r.status.includes("✅"));
  const notFound = results.filter(r => r.status.includes("NOT FOUND"));
  const noAccess = results.filter(r => r.status.includes("NO ACCESS"));
  const errors = results.filter(r => r.status.includes("ERROR") && !r.status.includes("NOT FOUND"));
  
  if (available.length > 0) {
    console.log("✅ AVAILABLE MODELS:");
    available.forEach(r => console.log(`   • ${r.model}`));
    console.log(`\n💡 Recommended: ${available[0].model}`);
    console.log(`   Set in .env: GEMINI_MODEL=${available[0].model}\n`);
  }
  
  if (notFound.length > 0) {
    console.log("❌ NOT FOUND (Model doesn't exist or not in your API):");
    notFound.forEach(r => console.log(`   • ${r.model}`));
    console.log("   → These models may not exist, or your API key type doesn't support them\n");
  }
  
  if (noAccess.length > 0) {
    console.log("🔒 NO ACCESS (Requires special permissions):");
    noAccess.forEach(r => console.log(`   • ${r.model}`));
    console.log("   → These models exist but your API key doesn't have access\n");
  }
  
  if (errors.length > 0) {
    console.log("⚠️  OTHER ERRORS:");
    errors.forEach(r => console.log(`   • ${r.model}: ${r.error}`));
  }
  
  console.log("\n" + "=".repeat(60));
  console.log("💡 WHY SOME MODELS AREN'T AVAILABLE:\n");
  console.log("1. API Key Type:");
  console.log("   • Google AI Studio keys: Limited to certain models");
  console.log("   • Vertex AI keys: Access to more models (enterprise)");
  console.log("   • Your key type determines which models you can use\n");
  
  console.log("2. Model Access Tiers:");
  console.log("   • Public models: Available to all (gemini-1.5-flash, gemini-1.5-pro)");
  console.log("   • Experimental models: Limited access (gemini-2.0-flash-exp)");
  console.log("   • Preview models: Early access only");
  console.log("   • Enterprise models: Vertex AI only\n");
  
  console.log("3. Regional Availability:");
  console.log("   • Some models may be region-restricted");
  console.log("   • Check Google AI Studio for your region's availability\n");
  
  console.log("4. API Version:");
  console.log("   • Different API versions expose different models");
  console.log("   • The @google/generative-ai SDK uses v1beta by default\n");
  
  console.log("🔗 Check your API key access at: https://aistudio.google.com/");
}

checkAllModels().catch(console.error);
