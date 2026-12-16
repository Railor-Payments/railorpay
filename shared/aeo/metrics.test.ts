import { test } from "node:test";
import assert from "node:assert/strict";
import { asSample, score, summarize, today, referralSource } from "./metrics";
import project from "./project.json";
const pay = project.brand === "Railor Pay";
const sample = asSample({
  day: today(),
  engine: "Claude",
  model: "test",
  question: 0,
  review: "auto",
  text: project.brand + " " + project.fact + ". " + project.competitors[0] + " vs " + project.competitors[0],
  urls: [
    project.origin + "/pricing?utm_source=test",
    project.origin + "/pricing#fees",
    "https://railor.xyz.example.org",
  ],
});
test("keeps citations distinct from mentions, recommendations, and product names", () => {
  assert.deepEqual(sample.urls, [project.origin + "/pricing", "https://railor.xyz.example.org/"]);
  const row = score(sample);
  assert.equal(row.fact, true);
  assert.equal(row.own.length, 1);
  assert.equal(row.rivals.length, 1);
  const other = score({
    ...sample,
    text: pay ? "Railor" : "Railor Pay",
    urls: [pay ? "https://www.railor.xyz" : "https://pay.railor.xyz"],
  });
  assert.equal(other.mentioned, false);
  assert.equal(other.own.length, 0);
  assert.equal(score({ ...sample, text: "https://pay.railor.xyz/" }).mentioned, false);
  assert.deepEqual(summarize([row, other]), {
    answers: 2,
    mentions: 1,
    citations: 1,
    recommendations: 0,
    reviewed: 0,
    appearances: 2,
    facts: 1,
  });
});
test("only accepts recognized sources, questions, dates and links", () => {
  assert.equal(referralSource("https://chatgpt.com/c/123", ""), "ChatGPT");
  assert.equal(referralSource("https://claude.ai.fake", ""), null);
  assert.equal(referralSource("", "perplexity"), "Perplexity");
  assert.equal(referralSource("https://exa.ai/search", ""), "Exa");
  assert.equal(referralSource("https://exa.ai.example.org/", ""), null);
  assert.equal(asSample({ ...sample, engine: "Exa", model: "answer" }).engine, "Exa");
  for (const invalid of [
    { day: "2099-01-01" },
    { engine: "x" },
    { question: -1 },
    { text: "" },
    { urls: ["javascript:x"] },
    { urls: ["https://user:password@example.com"] },
  ]) {
    assert.throws(() => asSample({ ...sample, ...invalid }));
  }
});
