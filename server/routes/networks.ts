import type { Express } from "express";
import { ARC_CHAIN_ID } from "../config.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { networkAnswers } from "../services/arcService.js";
import { solanaReady } from "../services/solanaReceipt.js";
import { callSolana, solanaRequest } from "../services/solanaRpc.js";

type State = "ok" | "off" | "wrong network" | "no answer";
const genesis = { test: "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG", live: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d" };

async function evm(chainId: number): Promise<State> {
  try { return await networkAnswers(chainId) ? "ok" : "wrong network"; } catch { return "no answer"; }
}

async function solana(test: boolean): Promise<State> {
  if (!solanaReady(test)) return "off";
  try {
    const answer = await callSolana(test, solanaRequest({ method: "getGenesisHash" })!);
    return answer.status !== 200 ? "no answer" : JSON.parse(answer.body).result === genesis[test ? "test" : "live"] ? "ok" : "wrong network";
  } catch { return "no answer"; }
}

let saved: { at: number; body: Promise<unknown> } | undefined;

/** Shows whether each network's RPC answers for the right network. Never shows the address or key. */
export function registerNetworkRoutes(app: Express) {
  app.get("/api/networks/status", rateLimit, async (_req, res) => {
    if (!saved || Date.now() - saved.at > 30_000) {
      saved = { at: Date.now(), body: Promise.all([evm(5042), evm(5042002), evm(8453), evm(84532), solana(false), solana(true)])
        .then(([arcLive, arcTest, baseLive, baseTest, solLive, solTest]) => ({
          // Live checkout is refused on every network unless the server runs on Arc mainnet.
          liveCheckout: ARC_CHAIN_ID === 5042,
          live: { arc: arcLive, base: baseLive, solana: solLive }, test: { arc: arcTest, base: baseTest, solana: solTest },
        })) };
    }
    res.json(await saved.body);
  });
}
