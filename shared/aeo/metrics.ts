import project from "./project.json";

export const engines = ["ChatGPT", "Claude", "Gemini", "Perplexity", "Exa"];
export type Sample = {
  pricing?: "correct" | "incorrect" | "unrated";
  day: string;
  engine: string;
  model: string;
  question: number;
  text: string;
  urls: string[];
  review: "auto" | "recommended" | "mentioned" | "absent";
};
export type Referral = { day: string; engine: string; visits: number; signups: number };
export type Report = { samples: Sample[]; referrals: Referral[]; start: string | null; automation: boolean };
export const today = () => new Date().toISOString().slice(0, 10);
export const dateOffset = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
export function engineFor(source: string) {
  const host = source.toLowerCase().replace(/^www\./, "");
  if (/^(chatgpt(\.com)?|chat\.openai\.com)$/.test(host)) return "ChatGPT";
  if (/^claude(\.ai)?$/.test(host)) return "Claude";
  if (/^gemini(\.google\.com)?$/.test(host)) return "Gemini";
  if (/^perplexity(\.ai)?$/.test(host)) return "Perplexity";
  if (host === "exa" || host === "exa.ai") return "Exa";
  return null;
}
export function referralSource(referrer: string, tag: string) {
  try {
    return engineFor(new URL(referrer).hostname) || engineFor(tag);
  } catch {
    return engineFor(tag);
  }
}

export function cleanUrl(raw: string) {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password || raw.length > 1024) return null;
    return url.origin + url.pathname;
  } catch {
    return null;
  }
}
export function asSample(raw: unknown): Sample {
  const s = raw as Sample;
  if (
    !s ||
    !engines.includes(s.engine) ||
    !Number.isInteger(s.question) ||
    !project.questions[s.question] ||
    typeof s.model !== "string" ||
    !s.model.trim() ||
    s.model.length > 100 ||
    typeof s.text !== "string" ||
    !s.text.trim() ||
    s.text.length > 12000 ||
    !Array.isArray(s.urls) ||
    s.urls.length > 30 ||
    s.urls.some((url) => typeof url !== "string" || !cleanUrl(url)) ||
    !["auto", "recommended", "mentioned", "absent"].includes(s.review) ||
    typeof s.day !== "string" ||
    !/^\d{4}-\d\d-\d\d$/.test(s.day) ||
    s.day > today() ||
    s.day < dateOffset(today(), -89) ||
    dateOffset(s.day, 0) !== s.day
  )
    throw new Error("Invalid sample");
  return {
    day: s.day,
    engine: s.engine,
    question: s.question,
    model: s.model.trim(),
    text: s.text.trim(),
    urls: [...new Set(s.urls.map((u) => cleanUrl(u)!))],
    review: s.review,
    pricing: s.pricing === "correct" || s.pricing === "incorrect" ? s.pricing : "unrated",
  };
}
const pay = project.brand === "Railor Pay";
const brand = pay ? /\brailor[\s-]*pay\b/i : /\brailor\b(?![\s-]*pay\b)/i;
export function score(s: Sample) {
  const prose = s.text.replace(/https?:\/\/\S+/gi, "").replace(/\b(?:pay\.)?railor\.xyz\b/gi, "");
  const mentioned = s.review === "auto" ? brand.test(prose) : s.review !== "absent";
  const own = s.urls.filter((url) => {
    const host = new URL(url).hostname;
    return pay ? host === "pay.railor.xyz" : ["www.railor.xyz", "railor.xyz"].includes(host);
  });
  const sentences = prose
    .split(/[\n!?]|\. /)
    .filter((line) => brand.test(line))
    .join(" ");
  const fact =
    mentioned &&
    (pay ? /(?:^|[^\d.])0?\.50*\s*%/.test(sentences) : /\bfree\b|no cost|without charge/i.test(sentences));
  const rivals = project.competitors.filter((name) => new RegExp("\\b" + name + "\\b", "i").test(prose));
  return { ...s, mentioned, own, fact, rivals };
}
export type Scored = ReturnType<typeof score>;
export function summarize(rows: Scored[]) {
  const mentions = rows.filter((r) => r.mentioned).length;
  const citations = rows.filter((r) => r.own.length).length;
  const recommendations = rows.filter((r) => r.review === "recommended").length;
  const reviewed = rows.filter((r) => r.review !== "auto").length;
  const appearances = rows.reduce((n, r) => n + r.rivals.length, mentions);
  const facts = rows.filter((r) => r.fact).length;
  return { answers: rows.length, mentions, citations, recommendations, reviewed, appearances, facts };
}
export const phases = [
  "Baseline",
  "Format test",
  "Guides & comparisons",
  "Citation review",
  "Conversion review",
];
