import type { Express, Request } from "express";
import { timingSafeEqual } from "crypto";
import { finishAttempts } from "../services/paymentAttempts.js";
import { expireDuePayments } from "../services/paymentService.js";
import { resendWebhooks } from "../services/webhookService.js";
import { expirePremium, findExpiredPremiumMerchants } from "../services/premiumService.js";

function fromScheduler(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(req.headers.authorization ?? ""), expected = Buffer.from("Bearer " + secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Vercel stops timers between requests, so regular work is started by its scheduler (see vercel.json). */
export function registerJobRoutes(app: Express) {
  app.get("/api/jobs/run", async (req, res) => {
    if (!fromScheduler(req)) return res.status(401).json({ error: "Unauthorized" });
    const result: Record<string, number | string> = {};
    const run = async (name: string, job: () => Promise<number>) => {
      try { result[name] = await job(); }
      catch (error) { result[name] = "failed"; console.error(`Job ${name} failed:`, error instanceof Error ? error.message : error); }
    };
    // Finish paid orders before closing old ones.
    await run("confirmed", () => finishAttempts());
    await run("expired", () => expireDuePayments());
    await run("premiumExpired", async () => {
      const merchants = await findExpiredPremiumMerchants();
      for (const id of merchants) await expirePremium(id);
      return merchants.length;
    });
    // Last, so events made by the steps above are already recorded.
    await run("webhooksResent", () => resendWebhooks());
    res.set("Cache-Control", "no-store").status(Object.values(result).includes("failed") ? 500 : 200).json(result);
  });
}
