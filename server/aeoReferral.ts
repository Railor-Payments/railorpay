import type { Request } from "express";
import { attribute } from "./aeo.js";

export async function countReferral(req: Request, engine: string | null, signup = false) {
  if (req.get("dnt") === "1" || req.get("sec-gpc") === "1" || req.session?.adminId) return;
  await attribute(req.ip ?? "", req.get("user-agent") ?? "", engine, signup).catch(() =>
    console.warn("AEO attribution unavailable"),
  );
}
