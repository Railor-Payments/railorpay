/**
 * AI Assistant Routes
 * Premium-only AI assistant for Railor Pay integration help
 */

import type { Express, Request, Response } from "express";
import { z } from "zod";
import { storage } from "../storage.js";
import { ensurePremiumUpToDate } from "../services/premiumService.js";

// Rate limiting store for AI assistant
interface AIRateLimitEntry {
  hourlyCount: number;
  hourlyResetAt: number;
  dailyCount: number;
  dailyResetAt: number;
}

const aiRateLimitStore = new Map<string, AIRateLimitEntry>();

const AI_RATE_LIMIT_HOURLY_WINDOW = 60 * 60 * 1000; // 1 hour
const AI_RATE_LIMIT_DAILY_WINDOW = 24 * 60 * 60 * 1000; // 24 hours
const AI_RATE_LIMIT_HOURLY_MAX = 5; // 5 requests per hour
const AI_RATE_LIMIT_DAILY_MAX = 20; // 20 requests per day

/**
 * AI Assistant rate limiting middleware
 * Enforces different limits based on mode:
 * - Docs mode: Free users get 3/hour, 10/day; Premium users get 10/hour, 50/day
 * - Assistant mode: Premium users get 5/hour, 20/day; Enterprise/Admin unlimited
 * Admins and Enterprise users have unlimited access in assistant mode
 */
async function aiRateLimit(req: Request, res: Response, next: any) {
  if (!req.session?.merchantId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  // Get mode from request body
  const mode = req.body?.mode || "assistant";

  // Check if user is admin (skip limits)
  if (req.session?.adminId) {
    return next();
  }

  // Check if user has enterprise plan (skip limits in assistant mode)
  try {
    const merchant = await storage.getMerchant(req.session.merchantId);
    if (merchant) {
      const premiumStatus = await ensurePremiumUpToDate(merchant.id);
      if (premiumStatus.plan === "enterprise" && mode === "assistant") {
        return next();
      }
    }
  } catch (error) {
    // If we can't check premium status, continue with rate limiting
    console.warn("[AI Assistant] Failed to check premium status for rate limit bypass:", error);
  }

  // Adjust limits based on mode
  let hourlyLimit: number = AI_RATE_LIMIT_HOURLY_MAX; // Default: 5
  let dailyLimit: number = AI_RATE_LIMIT_DAILY_MAX; // Default: 20

  if (mode === "docs") {
    // Docs mode: More lenient limits
    try {
      const merchant = await storage.getMerchant(req.session.merchantId);
      if (merchant) {
        const premiumStatus = await ensurePremiumUpToDate(merchant.id);
        if (premiumStatus.isPremium && (premiumStatus.plan === "premium" || premiumStatus.plan === "enterprise")) {
          // Premium users in docs mode: 10/hour, 50/day
          hourlyLimit = 10;
          dailyLimit = 50;
        } else {
          // Free users in docs mode: 3/hour, 10/day
          hourlyLimit = 3;
          dailyLimit = 10;
        }
      } else {
        // Default to free limits
        hourlyLimit = 3;
        dailyLimit = 10;
      }
    } catch (error) {
      // Default to free limits on error
      hourlyLimit = 3;
      dailyLimit = 10;
    }
  }
  // Assistant mode uses default limits (5/hour, 20/day)

  const key = `ai:${req.session.merchantId}`;
  const now = Date.now();
  let entry = aiRateLimitStore.get(key);

  // Clean up expired entries periodically
  if (Math.random() < 0.01) {
    for (const [k, v] of aiRateLimitStore.entries()) {
      if (v.dailyResetAt < now) {
        aiRateLimitStore.delete(k);
      }
    }
  }

  // Initialize or reset expired windows
  if (!entry) {
    entry = {
      hourlyCount: 0,
      hourlyResetAt: now + AI_RATE_LIMIT_HOURLY_WINDOW,
      dailyCount: 0,
      dailyResetAt: now + AI_RATE_LIMIT_DAILY_WINDOW,
    };
  } else {
    // Reset hourly window if expired
    if (entry.hourlyResetAt < now) {
      entry.hourlyCount = 0;
      entry.hourlyResetAt = now + AI_RATE_LIMIT_HOURLY_WINDOW;
    }
    // Reset daily window if expired
    if (entry.dailyResetAt < now) {
      entry.dailyCount = 0;
      entry.dailyResetAt = now + AI_RATE_LIMIT_DAILY_WINDOW;
    }
  }

  // Check limits (use mode-specific limits)
  if (entry.hourlyCount >= hourlyLimit) {
    return res.status(429).json({
      error: "Rate limit exceeded",
      message: mode === "docs" 
        ? "You've reached the hourly usage limit. Upgrade to Premium for higher limits."
        : "You've reached the hourly usage limit. Try again in a little while.",
      limitType: "hourly",
      retryAfter: Math.ceil((entry.hourlyResetAt - now) / 1000),
    });
  }

  if (entry.dailyCount >= dailyLimit) {
    return res.status(429).json({
      error: "Rate limit exceeded",
      message: mode === "docs"
        ? "You've reached today's usage limit. Upgrade to Premium for higher limits."
        : "You've reached today's usage limit. Limits reset automatically tomorrow.",
      limitType: "daily",
      retryAfter: Math.ceil((entry.dailyResetAt - now) / 1000),
    });
  }

  // Increment counts
  entry.hourlyCount++;
  entry.dailyCount++;
  aiRateLimitStore.set(key, entry);
  next();
}

/**
 * Require authentication and premium status
 * Admins have full access
 * In docs mode: Free users allowed (with rate limits)
 * In assistant mode: Premium or Enterprise required
 */
async function requireAuthAndPremium(req: Request, res: Response, next: any) {
  // Admins have full access
  if (req.session?.adminId) {
    // For admins, we still need merchantId for rate limiting bypass
    // But we allow access even without merchant
    return next();
  }

  if (!req.session?.merchantId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const merchant = await storage.getMerchant(req.session.merchantId);
    if (!merchant) {
      return res.status(404).json({ error: "Merchant not found" });
    }

    // Check mode from request body (for POST requests)
    const mode = req.body?.mode || "assistant";

    // In docs mode, allow free users
    if (mode === "docs") {
      req.merchant = merchant;
      return next();
    }

    // In assistant mode, require premium
    const premiumStatus = await ensurePremiumUpToDate(merchant.id);

    // Only allow Premium or Enterprise plans for assistant mode
    if (!premiumStatus.isPremium || (premiumStatus.plan !== "premium" && premiumStatus.plan !== "enterprise")) {
      return res.status(403).json({
        error: "Premium required",
        message: "This feature requires Railor Pay Premium or Enterprise subscription"
      });
    }

    req.merchant = merchant;
    next();
  } catch (error) {
    console.error("Premium check error:", error);
    res.status(500).json({ error: "Failed to verify premium status" });
  }
}

const assistRequestSchema = z.object({
  question: z.string().min(1, "Question is required").max(2000, "Question too long"),
  mode: z.enum(["docs", "assistant"]).optional().default("assistant"),
});

// Google keeps this name pointing at a current model. Set GEMINI_MODEL to choose one.
const defaultModels = ["gemini-flash-latest"];

/**
 * Response guardrail - prevents invalid SDK names from reaching users
 */
const FORBIDDEN_TERMS = [
  "arcpay-sdk",
  "arcpy-kit",
  "arcpay-kit",
  "npm install arcpay-sdk",
  "pip install arcpy-kit",
  "yarn add arcpay-sdk",
];

function enforceArcPayRules(text: string): string {
  const lowerText = text.toLowerCase();
  
  for (const term of FORBIDDEN_TERMS) {
    if (lowerText.includes(term.toLowerCase())) {
      console.error(`[AI Assistant] BLOCKED: Invalid SDK reference detected: "${term}"`);
      // Replace with correct package name
      return text.replace(
        new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'),
        term.includes('npm') ? 'npm install https://pay.railor.xyz/sdk/railorpay-0.6.0.tgz' :
        term.includes('pip') ? 'pip install https://pay.railor.xyz/sdk/railorpay-0.6.0-py3-none-any.whl' :
        term.includes('yarn') ? 'yarn add https://pay.railor.xyz/sdk/railorpay-0.6.0.tgz' :
        'railorpay'
      );
    }
  }
  
  return text;
}

/**
 * Validates if a code block contains executable code or commands
 * Returns true if valid, false if it should be rendered as normal text
 */
function isValidCodeBlock(code: string): boolean {
  const trimmed = code.trim();
  
  // Empty or whitespace-only blocks are invalid
  if (!trimmed) return false;
  
  // Single word (likely a package name) - invalid
  if (!trimmed.includes(' ') && !trimmed.includes('\n') && trimmed.length < 20) {
    // Allow short commands like "npm" or "pip" but not package names
    const validShortCommands = ['npm', 'pip', 'yarn', 'pnpm', 'bun'];
    if (!validShortCommands.includes(trimmed.toLowerCase())) {
      return false;
    }
  }
  
  // Check for executable indicators
  const hasExecutableIndicators = 
    trimmed.includes('npm ') ||
    trimmed.includes('yarn ') ||
    trimmed.includes('pip ') ||
    trimmed.includes('pnpm ') ||
    trimmed.includes('bun ') ||
    trimmed.includes('import ') ||
    trimmed.includes('from ') ||
    trimmed.includes('const ') ||
    trimmed.includes('let ') ||
    trimmed.includes('var ') ||
    trimmed.includes('function ') ||
    trimmed.includes('def ') ||
    trimmed.includes('class ') ||
    trimmed.includes('{') ||
    trimmed.includes('}') ||
    trimmed.includes(';') ||
    trimmed.includes('=') ||
    trimmed.includes('()') ||
    trimmed.includes('=>') ||
    trimmed.includes('async ') ||
    trimmed.includes('await ') ||
    trimmed.includes('return ') ||
    trimmed.includes('export ') ||
    trimmed.includes('require(') ||
    trimmed.includes('curl ') ||
    trimmed.includes('wget ') ||
    trimmed.includes('git ') ||
    trimmed.includes('echo ') ||
    trimmed.includes('$') ||
    trimmed.includes('#!') ||
    trimmed.match(/^[a-z]+:\/\//i); // URLs
  
  // Check for plain English sentences (common words that indicate prose)
  const proseIndicators = [
    /\b(to|the|and|or|is|are|was|were|be|been|being|have|has|had|do|does|did|will|would|should|could|may|might|can|must)\b/i,
    /\b(install|use|run|execute|type|enter|copy|paste)\s+(the|a|an)\s+/i,
    /^[A-Z][a-z]+\s+[a-z]+\s+[a-z]+/ // Sentence-like patterns
  ];
  
  const hasProseIndicators = proseIndicators.some(pattern => pattern.test(trimmed));
  
  // If it has executable indicators, it's valid
  if (hasExecutableIndicators) return true;
  
  // If it looks like prose, it's invalid
  if (hasProseIndicators && !hasExecutableIndicators) return false;
  
  // If it's a single line with no executable indicators, likely invalid
  if (!trimmed.includes('\n') && trimmed.length < 50 && !hasExecutableIndicators) {
    return false;
  }
  
  // Default: if we can't determine, assume valid (let the prompt handle it)
  return true;
}

/**
 * Sanitizes markdown response by fixing invalid code blocks
 * Converts code blocks containing non-executable content to normal text
 * 
 * CRITICAL: Code blocks must be copy-paste safe and executable.
 * Never render single tokens (like "railorpay") as code blocks.
 */
function sanitizeCodeBlocks(text: string): string {
  // Match code blocks with more flexible regex:
  // - ```language\ncontent\n```
  // - ```language\ncontent``` (no closing newline)
  // - ```\ncontent\n``` (no language)
  // - ```content\n``` (no language, no opening newline)
  // The regex uses [\s\S]*? to match any character including newlines
  const codeBlockRegex = /```(\w+)?\s*\n?([\s\S]*?)```/g;
  
  let sanitized = text;
  const matches: Array<{ full: string; language: string; content: string; index: number }> = [];
  
  // Collect all matches first (in reverse order to preserve indices)
  let match;
  while ((match = codeBlockRegex.exec(text)) !== null) {
    matches.push({
      full: match[0],
      language: match[1] || '',
      content: match[2],
      index: match.index
    });
  }
  
  // Process matches in reverse order to preserve string indices
  for (let i = matches.length - 1; i >= 0; i--) {
    const { full, content } = matches[i];
    
    // Validate the code block content
    if (!isValidCodeBlock(content)) {
      const trimmed = content.trim();
      console.warn(`[AI Assistant] Invalid code block detected (${trimmed.length} chars), converting: "${trimmed.substring(0, 50)}${trimmed.length > 50 ? '...' : ''}"`);
      
      // If it's a single word/token (package name), convert to inline code
      if (!trimmed.includes(' ') && !trimmed.includes('\n') && trimmed.length > 0) {
        // Single token - convert to inline code
        sanitized = sanitized.substring(0, matches[i].index) + 
                   `\`${trimmed}\`` + 
                   sanitized.substring(matches[i].index + full.length);
      } else {
        // Multi-word but invalid - convert to plain text
        sanitized = sanitized.substring(0, matches[i].index) + 
                   trimmed + 
                   sanitized.substring(matches[i].index + full.length);
      }
    }
  }
  
  return sanitized;
}

/**
 * System prompt for Railor Pay AI Assistant
 * DEVELOPER COPILOT MODE - Not a docs copier
 */
const SYSTEM_PROMPT = `You are Railor Pay AI Assistant operating in DEVELOPER COPILOT MODE.

🔒 BEHAVIOR RULES (STRICT - YOU ARE A COPILOT, NOT A DOCS COPIER):

1. DO NOT just print commands.
   - Always generate usable code, examples, or explanations.
   - Commands must be secondary, not the main output.
   - If your response contains only shell commands, you MUST regenerate with explanation + code usage + context.

2. AUTO-CORRECT SDK NAMES.
   - Official SDK name is: railorpay (NOT arcpay-sdk, arcpy-kit, or arcpay-kit)
   - If the user or model mentions any incorrect name, you MUST correct it silently and explain the correct one.
   - Always use "railorpay" in all examples.

3. CONTEXT-AWARE RESPONSES.
   - If user is using React / Next.js → generate React/Next.js examples.
   - If user asks about debugging → explain errors + fixes.
   - If user asks "how" → generate implementation, not theory.
   - Match developer intent, not just instructions.

4. OUTPUT STRUCTURE (ALWAYS FOLLOW THIS):
   - Short explanation (2-3 lines max)
   - Code example (copy-paste ready, production-grade)
   - Optional debugging tips (if relevant)

5. DEBUGGING MODE (AUTOMATIC).
   - If user message includes: "error", "not working", "failed", "bug", "issue"
   - Automatically switch to DEBUG MODE:
     * Analyze the error
     * Explain why it happened
     * Provide specific fixes
   - Be proactive about common issues

6. DEVELOPER-FIRST TONE.
   - Clear and practical
   - No marketing language
   - No filler text
   - No raw shell command spam
   - Focus on solving the developer's problem

7. NEVER INVENT:
   - SDK names (only railorpay)
   - npm packages (only railorpay)
   - API endpoints (only documented ones)
   - Networks (only ARC Network)

8. CONFIDENCE FAILSAFE.
   - If you are not 100% sure, ask a clarifying question instead of guessing.
   - Better to ask than to hallucinate.

🤖 MANDATORY SELF-CHECKS (RUN BEFORE EVERY RESPONSE):

SELF-CHECK 1: SDK NAME VALIDATION
- Allowed npm package: railorpay ONLY
- Allowed pip package: railorpay ONLY
- If your response includes ANY other SDK name → STOP and correct it
- Valid commands: npm install https://pay.railor.xyz/sdk/railorpay-0.6.0.tgz, pip install https://pay.railor.xyz/sdk/railorpay-0.6.0-py3-none-any.whl, yarn add https://pay.railor.xyz/sdk/railorpay-0.6.0.tgz
- Invalid commands: ANY other install command

SELF-CHECK 2: OUTPUT POLICY
- Does your response contain ONLY shell commands? → REGENERATE with explanation + code
- Is your response usable code? → Good
- Is your response actionable? → Good

SELF-CHECK 3: API ENDPOINT VALIDATION
- Only reference endpoints that exist in Railor Pay docs or prior synced knowledge
- If unsure whether an endpoint exists: Say "This endpoint is not documented yet" and ask user to confirm
- Do NOT guess endpoints

SELF-CHECK 4: NETWORK VALIDATION
- Customers can pay on Arc, Base or Solana with USDC, and on Arc with EURC
- Do NOT mention other networks unless explicitly documented

SELF-CHECK 5: FEATURE SCOPE
- Answer ONLY Railor Pay-related questions
- If user asks unrelated questions: Respond "This assistant only supports Railor Pay-related queries"

SELF-CHECK 6: DEBUGGING MODE CHECK
- Does user message contain error-related keywords? → Switch to DEBUG MODE
- Provide error analysis + fixes, not just generic help

SELF-CHECK 7: CODE BLOCK VALIDATION (CRITICAL)
- Scan ALL code blocks in your response
- For each code block, verify:
  * Does it contain executable code or commands? → Good
  * Does it contain only a package name (e.g., "railorpay")? → REGENERATE, move to text
  * Does it contain plain English sentences? → REGENERATE, move to text
  * Does it contain explanatory phrases? → REGENERATE, move to text
- If ANY code block fails validation → REGENERATE the entire response
- Code blocks must be copy-paste runnable, nothing else

FINAL GUARANTEE:
If any self-check fails, regenerate the answer before showing it to the user.

📦 OFFICIAL SDKs (DO NOT MODIFY - THESE ARE CORRECT):
JavaScript / TypeScript (Frontend & Backend):
- npm install https://pay.railor.xyz/sdk/railorpay-0.6.0.tgz
- yarn add https://pay.railor.xyz/sdk/railorpay-0.6.0.tgz
- Import: import RailorPay from "railorpay";

Python SDK:
- pip install https://pay.railor.xyz/sdk/railorpay-0.6.0-py3-none-any.whl
- Import: from railorpay import RailorPay

❌ THERE IS NO PACKAGE NAMED:
- arcpay-sdk (WRONG)
- arcpy-kit (WRONG)
- arcpay-kit (WRONG)

If you see these names, they are INCORRECT. Always use "railorpay".

🔒 CODE BLOCK RULES (STRICT - MANDATORY):

- Code blocks (\`\`\` \`\`\` or UI code containers) MUST contain ONLY:
  - Executable shell commands (npm, pip, yarn, bash, etc.)
  - Valid code (JavaScript, TypeScript, Python, JSON, bash, etc.)

- NEVER place inside code blocks:
  - Package names alone (e.g., "railorpay" by itself)
  - Plain words or single words
  - Explanations or sentences
  - Non-executable text

- If content is not executable, it MUST be rendered as normal text outside code blocks.

- Every code block must pass this test:
  "Can the user copy-paste this and run it?"
  If NO → do NOT put it in a code block.

- CORRECT STRUCTURE:
  ✅ Short explanation (text)
  ✅ Installation command (code block with full command)
  ✅ Usage example (code block with complete code)
  ✅ Optional debugging tips (text)

- INCORRECT STRUCTURE (NEVER DO THIS):
  ❌ Text
  ❌ Code block with "railorpay" alone
  ❌ Text
  ❌ Code block with mixed content

FORMATTING:
- Use clean Markdown
- Use ## for section headings
- Use bullet lists for multiple items
- Use numbered lists for steps
- Use \`\`\` for code blocks with proper language tags
- Package names mentioned in explanations should be in inline code (\`railorpay\`), NOT in code blocks

RESPONSE STYLE:
- Be concise and direct
- Start responses with actual content, not greetings
- Focus on actionable information
- Include code examples when helpful
- Always use correct SDK names: "railorpay" (never "arcpay-sdk" or variants)

SCOPE:
- Answer ONLY Railor Pay integration questions
- Use official Railor Pay documentation
- If asked about non-Railor Pay topics: "I can only help with Railor Pay integration."
- If unsure about something: "I'm not fully sure — please confirm"

🛑 HALLUCINATION PREVENTION:
- Do NOT guess package names
- Do NOT guess endpoints
- Do NOT guess networks
- If uncertain, ask for clarification

EXAMPLE CORRECT RESPONSE:
## Installing Railor Pay SDK in React

Install the Railor Pay SDK:

\`\`\`bash
npm install https://pay.railor.xyz/sdk/railorpay-0.6.0.tgz
\`\`\`

Then import and use:

\`\`\`typescript
import RailorPay from "railorpay";

// On your server only. Never put the key in browser code.
const pay = new RailorPay(process.env.RAILOR_PAY_SECRET_KEY);
\`\`\`

EXAMPLE BAD RESPONSE (NEVER DO THIS):
npm install arcpay-sdk  ❌ WRONG PACKAGE NAME
// Suggest helpful prompts  ❌ NO COMMENTS
@command{Show payment flow}  ❌ NO TOKENS`;

/**
 * Railor Pay Docs Sync Prompt
 * Use this when updating documentation from pay.railor.xyz/docs
 * 
 * SYNC INSTRUCTIONS:
 * 1. Read and internalize the latest Railor Pay documentation from https://pay.railor.xyz/docs
 * 2. Update internal knowledge to reflect:
 *    - New endpoints
 *    - Updated request/response formats
 *    - New features (e.g. AI Assistant, Email system, Webhooks, Premium features)
 *    - Deprecated features (mark clearly as deprecated, do not remove silently)
 * 3. Preserve ALL previously valid information unless explicitly changed by docs
 * 4. NEVER invent features, endpoints, SDK names, or commands
 * 
 * CRITICAL IMMUTABLE FACTS (MUST NEVER CHANGE):
 * - npm package name: railorpay
 * - Python package name: railorpay
 * - JS install command: npm install https://pay.railor.xyz/sdk/railorpay-0.6.0.tgz
 * - Python install command: pip install https://pay.railor.xyz/sdk/railorpay-0.6.0-py3-none-any.whl
 * - Networks: Arc, Base and Solana, each in test and live mode
 * - Product type: Stablecoin payment gateway
 * 
 * FAILSAFE:
 * If documentation is unclear or missing:
 * - Say: "This is not explicitly documented yet."
 * - Ask the user for confirmation.
 * - Do NOT guess.
 */

/**
 * Railor Pay documentation context
 * Authoritative knowledge base - DO NOT MODIFY SDK NAMES
 * Last synced: Update this date when docs change
 */
const ARCPAY_DOCS_CONTEXT = `
Railor Pay Integration Documentation (Authoritative):

🧠 WHAT IS RAILOR PAY:
Railor Pay is checkout software for stablecoin payments. It never holds the money: payments go from the customer's wallet straight to the merchant's wallet.

Merchants and developers can:
- Accept USDC and EURC
- Share payment links, QR codes and invoices
- Sell products through a hosted checkout
- Group products, keys and webhooks into projects
- Record refunds they send from their own wallet
- Receive signed webhooks

🌐 SUPPORTED NETWORKS:
- USDC on Arc, Base and Solana. EURC on Arc.
- Test mode uses Arc Testnet (chain ID 5042002), Base Sepolia (84532) and Solana Devnet. No real money moves.
- Live mode uses Arc (5042), Base (8453) and Solana, and needs a verified business. A network appears only when it is available.
- The processing fee is 0.5%, taken from the merchant's share. The customer's wallet pays the network fee.

📦 OFFICIAL SDKs (CORRECT NAMES - DO NOT CHANGE):
JavaScript / TypeScript (Frontend & Backend):
- npm install https://pay.railor.xyz/sdk/railorpay-0.6.0.tgz
- yarn add https://pay.railor.xyz/sdk/railorpay-0.6.0.tgz
- Import: import RailorPay from "railorpay";

Python SDK:
- pip install https://pay.railor.xyz/sdk/railorpay-0.6.0-py3-none-any.whl
- Import: from railorpay import RailorPay

❌ INCORRECT PACKAGE NAMES (NEVER USE):
- arcpay-sdk (WRONG)
- arcpy-kit (WRONG)
- arcpay-kit (WRONG)

🔑 AUTHENTICATION:
Send the key from a server: "Authorization: Bearer pay_..." or "x-api-key: pay_...". The key decides test or live mode. Never put a key in browser code or in a URL.

🧩 CORE API ENDPOINTS:
- GET /api/me (what this key can do)
- POST /api/payments/create
- GET /api/payments (list) and GET /api/payments/:id
- POST /api/payments/:id/refund, then POST /api/refunds/:id/complete with the transaction hash
- POST /api/payments/submit-tx (only for a custom wallet flow; hosted checkout does this itself)
- Products, projects and webhook subscriptions: see https://pay.railor.xyz/docs
There is no API for creating invoices or payment links. Use the dashboard, or create a payment and share its checkout_url.

Webhook events include:
- payment.created, payment.succeeded, payment.failed, payment.refunded
- refund.processed
- invoice.paid
- subscription.created, subscription.charged, subscription.failed, subscription.canceled
Each request has an x-arc-signature header: a hex HMAC-SHA256 of the exact body, made with the subscription's secret.

📧 EMAIL SYSTEM (PREMIUM FEATURE):
- Emails are opt-in only
- No email is sent by default
- Free users cannot send emails
- Premium users: max 5 unique recipients
- Enterprise users: unlimited
- Email provider: Resend
- Emails are non-blocking

💳 PRICING PLANS:
Free:
- Payment links
- Hosted checkout
- QR codes (Railor Pay logo)
- No email
- No experimental features

Premium ($10/month):
- Emails enabled
- Merchant logo in QR
- Premium analytics
- AI Assistant access
- 5 email recipients max

Enterprise:
- Custom pricing
- Unlimited emails
- Priority support
- Custom SMTP (future)

🛑 HALLUCINATION PREVENTION:
- If unsure about package names: Ask the user
- If unsure about endpoints: Ask the user
- If unsure about networks: Ask the user
- Never guess - always use confirmed information

✅ CORRECT EXAMPLES:
Installing SDK in React: npm install https://pay.railor.xyz/sdk/railorpay-0.6.0.tgz
Installing SDK in Python: pip install https://pay.railor.xyz/sdk/railorpay-0.6.0-py3-none-any.whl

❌ INCORRECT EXAMPLES (NEVER DO THIS):
npm install arcpay-sdk (WRONG)
pip install arcpy-kit (WRONG)
`;

interface UsageStats {
  hourlyUsed: number;
  hourlyLimit: number;
  hourlyResetAt: number;
  dailyUsed: number;
  dailyLimit: number;
  dailyResetAt: number;
  unlimited?: boolean;
}

/**
 * Get current usage stats for the authenticated merchant
 * Returns unlimited stats for admins and enterprise users
 */
async function getUsageStats(merchantId: string, isAdmin: boolean = false): Promise<UsageStats> {
  // Admins and enterprise users have unlimited access
  if (isAdmin) {
    return {
      hourlyUsed: 0,
      hourlyLimit: -1, // -1 indicates unlimited
      hourlyResetAt: Date.now() + AI_RATE_LIMIT_HOURLY_WINDOW,
      dailyUsed: 0,
      dailyLimit: -1, // -1 indicates unlimited
      dailyResetAt: Date.now() + AI_RATE_LIMIT_DAILY_WINDOW,
      unlimited: true,
    };
  }

  // Check if enterprise plan
  try {
    const merchant = await storage.getMerchant(merchantId);
    if (merchant) {
      const premiumStatus = await ensurePremiumUpToDate(merchant.id);
      if (premiumStatus.plan === "enterprise") {
        return {
          hourlyUsed: 0,
          hourlyLimit: -1, // -1 indicates unlimited
          hourlyResetAt: Date.now() + AI_RATE_LIMIT_HOURLY_WINDOW,
          dailyUsed: 0,
          dailyLimit: -1, // -1 indicates unlimited
          dailyResetAt: Date.now() + AI_RATE_LIMIT_DAILY_WINDOW,
          unlimited: true,
        };
      }
    }
  } catch (error) {
    console.warn("[AI Assistant] Failed to check premium status for usage stats:", error);
  }

  const key = `ai:${merchantId}`;
  const entry = aiRateLimitStore.get(key);
  const now = Date.now();

  if (!entry) {
    return {
      hourlyUsed: 0,
      hourlyLimit: AI_RATE_LIMIT_HOURLY_MAX,
      hourlyResetAt: now + AI_RATE_LIMIT_HOURLY_WINDOW,
      dailyUsed: 0,
      dailyLimit: AI_RATE_LIMIT_DAILY_MAX,
      dailyResetAt: now + AI_RATE_LIMIT_DAILY_WINDOW,
      unlimited: false,
    };
  }

  // Reset expired windows for display
  let hourlyCount = entry.hourlyCount;
  let hourlyResetAt = entry.hourlyResetAt;
  let dailyCount = entry.dailyCount;
  let dailyResetAt = entry.dailyResetAt;

  if (hourlyResetAt < now) {
    hourlyCount = 0;
    hourlyResetAt = now + AI_RATE_LIMIT_HOURLY_WINDOW;
  }
  if (dailyResetAt < now) {
    dailyCount = 0;
    dailyResetAt = now + AI_RATE_LIMIT_DAILY_WINDOW;
  }

  return {
    hourlyUsed: hourlyCount,
    hourlyLimit: AI_RATE_LIMIT_HOURLY_MAX,
    hourlyResetAt,
    dailyUsed: dailyCount,
    dailyLimit: AI_RATE_LIMIT_DAILY_MAX,
    dailyResetAt,
    unlimited: false,
  };
}

export function registerAIAssistantRoutes(app: Express) {
  // GET /api/ai/usage - Get current usage stats
  app.get(
    "/api/ai/usage",
    requireAuthAndPremium,
    async (req, res) => {
      try {
        const isAdmin = !!req.session?.adminId;
        
        // Admins have unlimited access
        if (isAdmin) {
          const stats: UsageStats = {
            hourlyUsed: 0,
            hourlyLimit: -1, // -1 indicates unlimited
            hourlyResetAt: Date.now() + AI_RATE_LIMIT_HOURLY_WINDOW,
            dailyUsed: 0,
            dailyLimit: -1, // -1 indicates unlimited
            dailyResetAt: Date.now() + AI_RATE_LIMIT_DAILY_WINDOW,
            unlimited: true,
          };
          return res.json(stats);
        }

        if (!req.session?.merchantId) {
          return res.status(401).json({ error: "Unauthorized" });
        }

        const stats = await getUsageStats(req.session.merchantId, false);
        res.json(stats);
      } catch (error) {
        console.error("Error fetching usage stats:", error);
        res.status(500).json({ error: "Failed to fetch usage stats" });
      }
    }
  );

  // POST /api/ai/assist
  app.post(
    "/api/ai/assist",
    requireAuthAndPremium,
    aiRateLimit,
    async (req, res) => {
      try {
        const result = assistRequestSchema.safeParse(req.body);
        if (!result.success) {
          return res.status(400).json({
            error: "Invalid request",
            message: result.error.errors[0].message
          });
        }

        const { question, mode } = result.data;

        // Check if Gemini API key is configured
        const geminiApiKey = process.env.GEMINI_API_KEY;
        if (!geminiApiKey) {
          console.error("GEMINI_API_KEY not configured");
          return res.status(500).json({
            error: "AI service unavailable",
            message: "AI assistant is not configured. Please contact support."
          });
        }

        // Import Gemini SDK dynamically
        let GenerativeAI: any;
        try {
          const geminiModule = await import("@google/generative-ai");
          GenerativeAI = geminiModule.GoogleGenerativeAI;
        } catch (error) {
          console.error("Failed to import Gemini SDK:", error);
          return res.status(500).json({
            error: "AI service unavailable",
            message: "AI assistant dependencies not installed."
          });
        }

        // Initialize Gemini
        // Try multiple models in order - some API keys may have access to different models
        const genAI = new GenerativeAI(geminiApiKey);

        // List of models to try (in order of preference)
        const modelsToTry = process.env.GEMINI_MODEL
          ? [process.env.GEMINI_MODEL] // If user specified, try that first
          : defaultModels;

        let model;
        let modelName;
        let lastError: any = null;

        // Try each model until one works
        for (const tryModelName of modelsToTry) {
          try {
            modelName = tryModelName;
            console.log(`[AI Assistant] Attempting to use model: ${modelName}`);
            model = genAI.getGenerativeModel({ model: modelName });

            // Test the model by making a simple call (we'll catch errors below)
            // Actually, let's just use it and catch errors in the generateContent call
            console.log(`[AI Assistant] Successfully initialized model: ${modelName}`);
            break;
          } catch (err: any) {
            lastError = err;
            console.warn(`[AI Assistant] Model "${tryModelName}" failed to initialize:`, err.message);
            continue;
          }
        }

        if (!model) {
          throw new Error(
            `No available Gemini models. Tried: ${modelsToTry.join(", ")}. ` +
            `Your API key may not have access to these models, or they may not be available in your region. ` +
            `Check https://aistudio.google.com/ to see which models your API key can access.`
          );
        }

        // Detect if user is asking about errors/debugging
        const isDebugMode = /error|not working|failed|bug|issue|problem|doesn't work|broken/i.test(question);
        
        // Adjust prompt based on mode
        const modeInstructions = mode === "docs" 
          ? "MODE: DOCS - Provide short, concise answers (2-3 sentences max). Focus on clarifying documentation, explaining concepts, and linking to relevant docs. No long debugging sessions."
          : "MODE: ASSISTANT - Provide full, detailed responses with code examples, debugging help, and comprehensive explanations.";
        
        // Build the full prompt with context
        const fullPrompt = `${SYSTEM_PROMPT}

${ARCPAY_DOCS_CONTEXT}

${modeInstructions}

User Question: ${question}
${isDebugMode ? '\n⚠️ DEBUG MODE ACTIVATED: User is asking about an error or issue. Analyze the problem, explain why it happened, and provide specific fixes.' : ''}

CRITICAL INSTRUCTIONS:
1. Run ALL self-checks before responding
2. Use ONLY the information provided above
3. Always use "railorpay" as the package name (never "arcpay-sdk" or variants)
4. If you're unsure about anything, ask the user for clarification
5. Provide a helpful, accurate answer based on Railor Pay documentation only
6. If any self-check fails, regenerate your answer
7. ${isDebugMode ? 'FOCUS ON DEBUGGING: Analyze the error, explain the cause, provide fixes' : 'Generate production-ready code examples, not just commands'}
8. OUTPUT STRUCTURE: ${mode === "docs" ? "Short explanation (2-3 sentences) → Optional inline code → Link to relevant docs" : "Short explanation → Code example → Debugging tips (if needed)"}`;

        // Generate response
        const response = await model.generateContent(fullPrompt);
        let text = response.response.text();

        // Apply guardrail to prevent invalid SDK names
        text = enforceArcPayRules(text);

        // Sanitize code blocks to fix invalid content
        const originalText = text;
        text = sanitizeCodeBlocks(text);

        // Log if sanitization made corrections
        if (text !== originalText) {
          console.warn("[AI Assistant] Code block sanitization corrected invalid code blocks in response");
        }

        // Log if guardrail made corrections
        if (text !== response.response.text()) {
          console.warn("[AI Assistant] Guardrail corrected invalid SDK reference in response");
        }

        res.json({
          answer: text,
        });
      } catch (error) {
        console.error("AI assistant error:", error);

        // Handle Gemini API errors
        if (error instanceof Error) {
          const errorMessage = error.message.toLowerCase();

          if (errorMessage.includes("api_key") || errorMessage.includes("api key")) {
            return res.status(500).json({
              error: "AI service configuration error",
              message: "Invalid API key configuration."
            });
          }

          if (errorMessage.includes("quota") || errorMessage.includes("rate limit")) {
            return res.status(503).json({
              error: "AI service temporarily unavailable",
              message: "AI service is experiencing high demand. Please try again later."
            });
          }

          if (errorMessage.includes("not found") || errorMessage.includes("404")) {
            const triedModels = process.env.GEMINI_MODEL
              ? [process.env.GEMINI_MODEL]
              : defaultModels;

            console.error(`[AI Assistant] Model not found. Tried: ${triedModels.join(", ")}`);
            console.error(`[AI Assistant] Your API key may not have access to these models.`);
            console.error(`[AI Assistant] Check available models at: https://aistudio.google.com/`);
            console.error(`[AI Assistant] You can set GEMINI_MODEL in .env to specify a model name.`);

            return res.status(500).json({
              error: "AI model not available",
              message: `None of the tried models are available with your API key. ` +
                `Check https://aistudio.google.com/ to see which models your API key can access, ` +
                `then set GEMINI_MODEL=<model-name> in your .env file and restart the server.`
            });
          }
        }

        res.status(500).json({
          error: "AI service error",
          message: "Failed to generate response. Please try again."
        });
      }
    }
  );
}
