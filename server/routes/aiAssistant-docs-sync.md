# Railor Pay AI Assistant - Docs Sync Guide

## 📘 Docs-Sync Prompt (For Future Updates)

Use this prompt whenever Railor Pay documentation changes or new features are added.

### When to Use:
- ✅ You update backend APIs
- ✅ You add new dashboard features
- ✅ You change pricing / plans
- ✅ You add new SDK methods
- ✅ You add/remove email behavior
- ✅ You add new chains (future)

### Sync Prompt:

```
You are syncing your knowledge with the official Railor Pay documentation.

SOURCE OF TRUTH:
- https://pay.railor.xyz/docs
- Internal Railor Pay dashboard behavior
- Official SDKs and APIs

TASK:
1. Read and internalize the latest Railor Pay documentation.
2. Update your internal knowledge to reflect:
   - New endpoints
   - Updated request/response formats
   - New features (e.g. AI Assistant, Email system, Webhooks, Premium features)
   - Deprecated features (mark clearly as deprecated, do not remove silently)
3. Preserve ALL previously valid information unless explicitly changed by docs.
4. NEVER invent features, endpoints, SDK names, or commands.

CRITICAL IMMUTABLE FACTS (MUST NEVER CHANGE):
- npm package name: railorpay
- Python package name: railorpay
- JS install command: npm install railorpay
- Python install command: pip install railorpay
- Network: ARC Network (testnet during beta)
- Product type: Stablecoin payment gateway

OUTPUT FORMAT:
- Use clear sections:
  - "What's New"
  - "Updated Behavior"
  - "Deprecated (if any)"
- When answering users later, ALWAYS reflect the latest synced state.

FAILSAFE:
If documentation is unclear or missing:
- Say: "This is not explicitly documented yet."
- Ask the user for confirmation.
- Do NOT guess.

CONFIRMATION:
End the sync by internally marking:
"Railor Pay docs synced successfully on <DATE>"
```

### How to Apply:

1. Copy the sync prompt above
2. Update `ARCPAY_DOCS_CONTEXT` in `server/routes/aiAssistant.ts`
3. Add new information while preserving immutable facts
4. Test with a sample query to ensure accuracy
5. Deploy and monitor for any hallucinations

## 🔒 Response Guardrail

The guardrail function (`enforceArcPayRules`) automatically:
- Detects forbidden SDK names
- Replaces them with correct names
- Logs corrections for monitoring

### Forbidden Terms (Auto-corrected):
- `arcpay-sdk` → `railorpay`
- `arcpy-kit` → `railorpay`
- `arcpay-kit` → `railorpay`
- `npm install arcpay-sdk` → `npm install railorpay`
- `pip install arcpy-kit` → `pip install railorpay`
- `yarn add arcpay-sdk` → `yarn add railorpay`

## ✅ Self-Check Rules

The AI Assistant automatically runs 6 self-checks before every response:

1. **SDK Name Validation** - Only allows `railorpay`
2. **API Endpoint Validation** - Only documented endpoints
3. **Network Validation** - Only ARC Network
4. **Feature Scope** - Only Railor Pay questions
5. **Confidence Filter** - Asks if unsure
6. **Output Quality** - Copy-paste ready code

These are enforced in the system prompt and cannot be bypassed.
