// Daily public answer sampling. No dependencies and no provider calls by default.
import { readFileSync, appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
export const project = JSON.parse(
  readFileSync(new URL("../shared/aeo/project.json", import.meta.url), "utf8"),
);
const env = process.env;
const targets = [
  ["ChatGPT", "OPENAI"],
  ["Claude", "ANTHROPIC"],
  ["Gemini", "GEMINI"],
  ["Perplexity", "PERPLEXITY"],
  ["Exa", "EXA"],
];

export function request(engine, model, key, prompt) {
  let url, body;
  const headers = { "Content-Type": "application/json" };
  switch (engine) {
    case "ChatGPT":
      url = "https://api.openai.com/v1/responses";
      headers.Authorization = "Bearer " + key;
      body = {
        model,
        store: false,
        input: prompt,
        tools: [{ type: "web_search" }],
        tool_choice: "required",
        max_output_tokens: 2000,
      };
      break;
    case "Claude":
      url = "https://api.anthropic.com/v1/messages";
      headers["x-api-key"] = key;
      headers["anthropic-version"] = "2023-06-01";
      body = {
        model,
        max_tokens: 1800,
        tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 2 }],
        messages: [{ role: "user", content: prompt }],
      };
      break;
    case "Gemini":
      url =
        "https://generativelanguage.googleapis.com/v1beta/models/" +
        encodeURIComponent(model) +
        ":generateContent";
      headers["x-goog-api-key"] = key;
      body = { contents: [{ parts: [{ text: prompt }] }], tools: [{ google_search: {} }] };
      break;
    case "Exa":
      url = "https://api.exa.ai/answer";
      headers["x-api-key"] = key;
      body = { query: prompt };
      break;
    case "Perplexity":
      url = "https://api.perplexity.ai/chat/completions";
      headers.Authorization = "Bearer " + key;
      body = { model, max_tokens: 1800, messages: [{ role: "user", content: prompt }] };
      break;
    default:
      throw Error("Unsupported engine");
  }
  return [
    url,
    {
      headers,
      body: JSON.stringify(body),
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(75000),
    },
  ];
}
export function parse(engine, data) {
  let parts = [],
    urls = [];
  if (engine === "ChatGPT") {
    if (data.status !== "completed") throw Error("Incomplete response");
    const blocks = data.output.flatMap((o) => o.content ?? []).filter((p) => p.type === "output_text");
    parts = blocks.map((p) => p.text);
    urls = blocks.flatMap((p) => p.annotations ?? []).map((c) => c.url);
  } else if (engine === "Claude") {
    if (
      data.content.some((p) => p.content?.type === "web_search_tool_result_error") ||
      data.stop_reason !== "end_turn"
    )
      throw Error("Incomplete search");
    parts = data.content.filter((p) => p.type === "text").map((p) => p.text);
    urls = data.content.flatMap((p) => p.citations ?? []).map((c) => c.url);
  } else if (engine === "Gemini") {
    const c = data.candidates[0];
    if (c.finishReason !== "STOP") throw Error("Incomplete response");
    parts = c.content.parts.filter((p) => !p.thought).map((p) => p.text);
    const meta = c.groundingMetadata;
    urls = (meta?.groundingSupports ?? [])
      .flatMap((s) => s.groundingChunkIndices ?? [])
      .map((i) => meta.groundingChunks?.[i]?.web?.uri);
  } else if (engine === "Exa") {
    if (typeof data.answer !== "string" || !Array.isArray(data.citations)) throw Error("Incomplete response");
    parts = [data.answer];
    urls = data.citations.map((citation) => citation?.url);
  } else {
    if (engine !== "Perplexity") throw Error("Unsupported engine");
    parts = [data.choices[0].message.content];
    urls = data.citations ?? [];
  }
  const text = parts.join(" ").trim();
  if (!text || text.length > 12000) throw Error("Empty or oversized answer");
  return {
    text,
    urls: [...new Set(urls.filter((u) => typeof u === "string" && u.startsWith("https://")))].slice(0, 30),
  };
}

// Resolve only Google's own grounding redirect, never fetch a model-supplied destination.
async function source(raw) {
  try {
    let url = new URL(raw);
    if (
      url.origin === "https://vertexaisearch.cloud.google.com" &&
      url.pathname.startsWith("/grounding-api-redirect/")
    ) {
      const r = await fetch(url, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(5000) });
      if (r.headers.get("location")) url = new URL(r.headers.get("location"));
    }
    if (url.protocol === "https:" && !url.username && !url.password && url.pathname.length < 900)
      return url.origin + url.pathname;
  } catch {}
}
async function audit() {
  const checks = [
    ...project.pages,
    "/robots.txt",
    "/sitemap.xml",
    "/llms.txt",
    "/llms-full.txt",
    "/pricing.md",
  ];
  let failed = 0;
  for (const path of checks) {
    try {
      const r = await fetch(project.origin + path, { signal: AbortSignal.timeout(30000) });
      const html = await r.text();
      const body = html
        .replace(
          /<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<head\b[^>]*>[\s\S]*?<\/head>/gi,
          "",
        )
        .replace(/<[^>]+>/g, " ")
        .trim();
      const valid = path.endsWith(".xml")
        ? /<urlset\b/.test(html)
        : path.endsWith(".txt") || path.endsWith(".md")
          ? !/<html\b/i.test(html) && body.length > 40
          : body.length > 160 && /<h1\b/i.test(html) && /rel=["']canonical/.test(html);
      if (!r.ok || !valid) throw Error("Check failed");
      console.log("OK", path, r.status, body.length);
    } catch {
      console.error("Check public response:", path);
      failed++;
    }
  }
  if (failed) process.exitCode = 1;
}
export function questions(selection) {
  const all = [...project.questions.entries()];
  if (!selection) return all;
  if (!/^[1-9]\d*$/.test(selection) || Number(selection) > all.length)
    throw Error("Invalid question number");
  return [all[Number(selection) - 1]];
}

export async function collect(engine, model, key, prompt, send = fetch, delay = 2000) {
  for (let attempt = 0; ; attempt++) {
    const args = request(engine, model, key, prompt);
    try {
      const response = await send(...args);
      if (!response.ok) throw Error("Provider HTTP " + response.status);
      return parse(engine, await response.json());
    } catch (error) {
      // Retry one transient or incomplete Exa answer. Never retry billing or quota errors.
      if (attempt || engine !== "Exa" || /^Provider HTTP 4/.test(error.message)) throw error;
      console.warn("Retrying an unavailable Exa answer once");
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

export async function run() {
  if (process.argv.includes("--audit")) return audit();
  const selected = questions(env.AEO_QUESTION);
  const enabled = targets.filter(([, name]) => env["AEO_" + name + "_KEY"] && env["AEO_" + name + "_MODEL"]);
  if (!process.argv.includes("--live")) {
    console.log("Dry run:", selected.length, "questions.", enabled.length, "configured engines.");
    return;
  }
  if (!enabled.length || (env.AEO_INGEST_SECRET?.length ?? 0) < 32)
    throw Error("Set AEO_INGEST_SECRET and at least one engine key and model");
  const day = new Date().toISOString().slice(0, 10);
  let successes = 0;
  for (const [engine, name] of enabled) {
    const model = env["AEO_" + name + "_MODEL"];
    for (const [question, q] of selected) {
      try {
        const { text, urls } = await collect(
          engine,
          model,
          env["AEO_" + name + "_KEY"],
          q + " Search the web and cite the public sources you use.",
        );
        const sources = (await Promise.all(urls.map(source))).filter(Boolean);
        const saved = await fetch(project.origin + "/api/internal/aeo", {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(20000),
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + env.AEO_INGEST_SECRET },
          body: JSON.stringify({ day, engine, model, question, text, urls: sources, review: "auto" }),
        });
        if (!saved.ok) throw Error("Ingestion HTTP " + saved.status);
        successes++;
      } catch (e) {
        console.error(
          engine,
          "question",
          question + 1,
          /^(Provider|Ingestion) HTTP \d+$/.test(e.message) ? e.message : "Sample unavailable",
        );
        process.exitCode = 1;
        if (/^(Provider HTTP (401|402|403|429)|Ingestion HTTP)/.test(e.message)) break;
      }
    }
  }
  const summary = successes + " / " + selected.length * enabled.length + " samples stored";
  console.log(summary);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, summary + "\n");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run();
