import type { Express } from "express";
import { rateLimit } from "../middleware/rateLimit.js";
import { solanaReady } from "../services/solanaReceipt.js";
import { callSolana, solanaRequest, solanaRpc } from "../services/solanaRpc.js";

export function registerSolanaRoutes(app: Express) {
  // Lets the dashboard offer Solana only when a customer could really pay with it.
  app.get("/api/solana/status", rateLimit, (_req, res) => {
    res.json({ test: solanaReady(true), live: solanaReady(false) });
  });

  // The browser needs Solana to build and send a payment. The provider key stays here.
  app.post("/api/solana/:mode(test|live)/rpc", rateLimit, async (req, res) => {
    const test = req.params.mode === "test";
    const request = solanaRequest(req.body);
    if (!request) return res.status(400).json({ error: "This Solana request is not supported." });
    if (!solanaRpc(test)) return res.status(503).json({ error: "Solana is not configured yet." });
    try {
      const answer = await callSolana(test, request);
      res.set("Cache-Control", "no-store").status(answer.status).type("application/json").send(answer.body);
    } catch (error) {
      console.error("Solana request failed:", error instanceof Error ? error.name : "unknown error");
      res.status(502).json({ error: "Solana could not be reached. Try again shortly." });
    }
  });
}
