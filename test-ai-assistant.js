/**
 * Quick test script for AI Assistant endpoint
 * Run with: node test-ai-assistant.js
 */

const testAIAssistant = async () => {
  const baseUrl = process.env.TEST_URL || "http://localhost:5000";
  const testQuestion = "How do I create a payment with ArcPay?";

  console.log("🧪 Testing AI Assistant Endpoint");
  console.log(`📍 URL: ${baseUrl}/api/ai/assist`);
  console.log(`❓ Question: ${testQuestion}\n`);

  try {
    const response = await fetch(`${baseUrl}/api/ai/assist`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ question: testQuestion }),
      credentials: "include", // Include cookies for session
    });

    console.log(`📊 Status: ${response.status} ${response.statusText}`);

    const data = await response.json();
    
    if (response.ok) {
      console.log("✅ Success!");
      console.log(`💬 Answer: ${data.answer.substring(0, 200)}...`);
    } else {
      console.log("❌ Error Response:");
      console.log(JSON.stringify(data, null, 2));
      
      if (response.status === 401) {
        console.log("\n⚠️  Note: This requires authentication. Make sure you're logged in.");
      } else if (response.status === 403) {
        console.log("\n⚠️  Note: This requires Premium/Enterprise subscription.");
      } else if (response.status === 429) {
        console.log("\n⚠️  Note: Rate limit exceeded. Wait before trying again.");
      } else if (response.status === 500) {
        console.log("\n⚠️  Note: Server error. Check if GEMINI_API_KEY is set and database is connected.");
      }
    }
  } catch (error) {
    console.error("❌ Request failed:", error.message);
    console.log("\n💡 Make sure:");
    console.log("   1. Server is running (npm run server)");
    console.log("   2. GEMINI_API_KEY is set in .env");
    console.log("   3. You're authenticated (logged in)");
    console.log("   4. You have Premium/Enterprise subscription");
  }
};

testAIAssistant();
