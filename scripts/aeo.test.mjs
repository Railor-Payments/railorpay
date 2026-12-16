import { test } from "node:test";
import assert from "node:assert/strict";
import { request, parse, project } from "./aeo.mjs";
const link = project.origin + "/pricing";
const cases = [
  [
    "ChatGPT",
    {
      status: "completed",
      output: [{ content: [{ type: "output_text", text: "Example", annotations: [{ url: link }] }] }],
    },
  ],
  [
    "Claude",
    { stop_reason: "end_turn", content: [{ type: "text", text: "Example", citations: [{ url: link }] }] },
  ],
  [
    "Gemini",
    {
      candidates: [
        {
          finishReason: "STOP",
          content: { parts: [{ text: "Example" }] },
          groundingMetadata: {
            groundingChunks: [{ web: { uri: link } }],
            groundingSupports: [{ groundingChunkIndices: [0] }],
          },
        },
      ],
    },
  ],
  ["Exa", { answer: "Example", citations: [{ url: link }, { url: link }, { url: "http://ignored" }] }],
  ["Perplexity", { choices: [{ message: { content: "Example" } }], citations: [link] }],
];
for (const [engine, data] of cases)
  test(engine + " request and source extraction", () => {
    const [url, opts] = request(engine, "model", "test-secret", "ask this");
    assert(!url.includes("test-secret"));
    assert(opts.body.includes("ask this"));
    if (engine === "Exa") {
      assert.equal(url, "https://api.exa.ai/answer");
      assert.equal(opts.headers["x-api-key"], "test-secret");
      assert.deepEqual(JSON.parse(opts.body), { query: "ask this" });
      assert.throws(() => parse(engine, { answer: "Incomplete" }));
    }
    assert.deepEqual(parse(engine, data), { text: "Example", urls: [link] });
    assert.throws(() => parse(engine, {}));
  });
