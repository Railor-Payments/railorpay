// Only these labels and UTC dates can leave the parser. Never retain input rows,
// user agents, paths or provider-supplied strings in dashboard state.
const names: [string, RegExp][] = [
  ["OpenAI", /\b(?:GPTBot|OAI-SearchBot|ChatGPT-User)\b/i],
  ["Anthropic", /\b(?:ClaudeBot|Claude-Web|Claude-User|Claude-SearchBot|Claude-Code|anthropic-ai)\b/i],
  ["Perplexity", /\bPerplexity(?:Bot|-User)\b/i],
  ["Google AI", /\b(?:Google-CloudVertexBot|GoogleAgent-Mariner|Gemini-Deep-Research|NotebookLM)\b/i],
  ["Meta", /\bMeta-External(?:Agent|Fetcher)\b/i],
  ["Amazon", /\bAmazonbot\b/i],
  ["Mistral", /\bMistralAI-User\b/i],
  ["DeepSeek", /\bDeepSeekBot\b/i],
  ["You.com", /\bYouBot\b/i],
  ["DuckDuckGo", /\bDuckAssistBot\b/i],
];
const ambiguous = "Ambiguous automation";
const other = "Other traffic";
const aliases = new Map([
  ["claude", "Anthropic"],
  ["chatgpt", "OpenAI"],
  ["gemini", "Google AI"],
]);

function classify(agent: string, label: string) {
  // A browser-shaped request is never enough to assign a platform.
  const fromLabel =
    aliases.get(label.toLowerCase()) ||
    names.find(([name, pattern]) => name.toLowerCase() === label.toLowerCase() || pattern.test(label))?.[0];
  if (fromLabel) return { name: fromLabel, verified: true };
  const match = names.find(([, pattern]) => pattern.test(agent));
  const unclear = /bot|crawler|spider|headless|AI Assistant|AI Search/i.test(agent + " " + label);
  return { name: match?.[0] ?? (unclear || !agent ? ambiguous : other), verified: false };
}

// One CDN request per line. Support quoted commas and escaped double quotes,
// rejecting malformed fields instead of shifting the selected columns.
function fields(line: string) {
  const values: string[] = [];
  const re = /^(?:"((?:[^"]|"")*)"|([^",]*))(?:,|$)/;
  let offset = 0;
  while (offset < line.length) {
    const part = re.exec(line.slice(offset));
    if (!part) throw Error("Check CSV quoting. Use one request per line.");
    offset += part[0].length;
    values.push((part[1]?.replace(/""/g, '"') ?? part[2] ?? "").trim());
    if (values.length > 4)
      throw Error("Use only the three required columns and the optional verified_bot column.");
  }
  if (line.endsWith(",")) values.push("");
  return values;
}

function utcDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)) return null;
  const day = value.slice(0, 10);
  const instant = Date.parse(value);
  if (
    !Number.isFinite(instant) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    return null;
  return new Date(instant).toISOString().slice(0, 10);
}

export function parseCrawlerCsv(csv: string) {
  const lines = csv.trim().split(/\r?\n/);
  const header = fields(lines.shift() || "").map((s) => s.toLowerCase().replace(/[- _]/g, ""));
  const required = ["date", "path", "useragent"];
  if (
    !required.every((name) => header.includes(name)) ||
    new Set(header).size !== header.length ||
    header.some((name) => ![...required, "verifiedbot"].includes(name))
  ) {
    throw Error("Use date,path,user_agent and optionally verified_bot. Remove all other columns.");
  }
  const byDay = new Map<string, Map<string, number>>();
  const totals = new Map<string, number>();
  let requests = 0,
    named = 0,
    verified = 0;
  for (const [idx, line] of lines.entries()) {
    if (!line.trim()) continue;
    const row = fields(line);
    const read = (name: string) => row[header.indexOf(name)] ?? "";
    const day = utcDay(read("date"));
    if (row.length !== header.length || !day || !/^\/(?!\/)[^?#\s]*$/.test(read("path"))) {
      throw Error(
        "Check line " +
          (idx + 2) +
          ". Use an ISO date and a path beginning with / without query strings or fragments.",
      );
    }
    const bot = classify(read("useragent"), read("verifiedbot"));
    if (!byDay.has(day)) byDay.set(day, new Map());
    if (byDay.size > 366) throw Error("Import no more than 366 distinct dates at a time.");
    const counts = byDay.get(day)!;
    counts.set(bot.name, (counts.get(bot.name) ?? 0) + 1);
    totals.set(bot.name, (totals.get(bot.name) ?? 0) + 1);
    requests++;
    if (bot.name !== ambiguous && bot.name !== other) named++;
    if (bot.verified) verified++;
  }
  if (!requests) throw Error("No requests found in this file.");
  return {
    requests,
    named,
    verified,
    totals: Array.from(totals).sort((a, b) => b[1] - a[1]),
    days: Array.from(byDay, ([day, counts]) => ({
      day,
      counts: Object.fromEntries(counts) as Record<string, number>,
    })).sort((a, b) => b.day.localeCompare(a.day)),
  };
}
