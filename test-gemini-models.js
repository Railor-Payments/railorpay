/**
 * Test which Gemini models are available with your API key
 * Run with: node test-gemini-models.js
 */

import { GoogleGenerativeAI } from "@google/generative-ai";
import { config } from "dotenv";
import { resolve } from "path";

// Load .env
config({ path: resolve(process.cwd(), ".env") });

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.error("❌ GEMINI_API_KEY not found in .env file");
  process.exit(1);
}

console.log("🔍 Testing Gemini API models with your API key...\n");
console.log(`API Key: ${apiKey.substring(0, 20)}...${apiKey.substring(apiKey.length - 4)}\n`);

const modelsToTest = [
  "gemini-1.5-flash",
  "gemini-1.5-pro",
  "gemini-2.0-flash-exp",
  "gemini-pro",
];

const genAI = new GoogleGenerativeAI(apiKey);

async function testModel(modelName) {
  try {
    const model = genAI.getGenerativeModel({ model: modelName });
    const result = await model.generateContent("Say 'test' if you can read this.");
    const response = await result.response;
    const text = response.text();
    
    if (text) {
      console.log(`✅ ${modelName} - WORKS!`);
      return true;
    }
  } catch (error) {
    const errorMsg = error.message || String(error);
    if (errorMsg.includes("404") || errorMsg.includes("not found")) {
      console.log(`❌ ${modelName} - Not available (404)`);
    } else if (errorMsg.includes("API_KEY") || errorMsg.includes("API key")) {
      console.log(`❌ ${modelName} - Invalid API key`);
    } else if (errorMsg.includes("quota") || errorMsg.includes("rate limit")) {
      console.log(`⚠️  ${modelName} - Quota/rate limit issue`);
    } else {
      console.log(`❌ ${modelName} - Error: ${errorMsg.substring(0, 100)}`);
    }
    return false;
  }
}

async function testAllModels() {
  const results = [];
  
  for (const modelName of modelsToTest) {
    const works = await testModel(modelName);
    results.push({ model: modelName, works });
    // Small delay between tests
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  
  console.log("\n📊 Summary:");
  console.log("=".repeat(50));
  
  const workingModels = results.filter(r => r.works).map(r => r.model);
  const failedModels = results.filter(r => !r.works).map(r => r.model);
  
  if (workingModels.length > 0) {
    console.log("\n✅ Working models:");
    workingModels.forEach(m => console.log(`   - ${m}`));
    console.log(`\n💡 Set this in your .env file:`);
    console.log(`   GEMINI_MODEL=${workingModels[0]}`);
  } else {
    console.log("\n❌ No models are working!");
    console.log("\n💡 Possible issues:");
    console.log("   1. API key is invalid or expired");
    console.log("   2. API key doesn't have access to Gemini models");
    console.log("   3. Check your API key at: https://aistudio.google.com/");
    console.log("   4. Make sure billing is enabled and you have credits");
  }
  
  if (failedModels.length > 0) {
    console.log("\n❌ Failed models:");
    failedModels.forEach(m => console.log(`   - ${m}`));
  }
}

testAllModels().catch(console.error);
