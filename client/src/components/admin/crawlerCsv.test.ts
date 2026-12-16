import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCrawlerCsv } from "./crawlerCsv";

test("aggregates counts by UTC date without retaining raw fields or treating ordinary browsers as bots", () => {
  const report = parseCrawlerCsv(
    [
      "date,path,user_agent,verified_bot",
      '2026-12-16T23:55:00-02:00,/only-in-file,"Mozilla/5.0 (x, y) ClaudeBot/1.0",',
      "2026-12-17,/pricing,Chrome/58.0,DeepSeek",
      "2026-12-17,/pricing,Chrome/58.0,",
      "2026-12-16,/pricing,SomeBot,",
      "2026-12-16,/pricing,ChatGPT-User/1,",
      "2026-12-16,/pricing,GPTBot,",
    ].join("\r\n"),
  );
  assert.equal(report.requests, 6);
  assert.equal(report.named, 4);
  assert.equal(report.verified, 1);
  assert.deepEqual(report.days[0]?.counts, { Anthropic: 1, DeepSeek: 1, "Other traffic": 1 });
  assert.deepEqual(report.days[1]?.counts, { "Ambiguous automation": 1, OpenAI: 2 });
  assert.doesNotMatch(JSON.stringify(report), /only-in-file|Chrome|Mozilla|GPTBot/);
});

test("accepts minimal exports and rejects private columns, query strings and broken records", () => {
  assert.equal(parseCrawlerCsv("Date,User-Agent,Path\n2026-01-01,ClaudeBot,/").named, 1);
  for (const text of [
    "date,path,user_agent,IP\n2026-01-01,/,ClaudeBot,127.0.0.1",
    "date,path,user_agent\n2026-01-01,/?email=test,ClaudeBot",
    "date,path,user_agent\n2026-02-31,/,ClaudeBot",
    'date,path,user_agent\n2026-02-01,/,"unclosed',
    "date,path,user_agent\n",
  ])
    assert.throws(() => parseCrawlerCsv(text));
});
