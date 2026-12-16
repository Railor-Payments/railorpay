import { test } from "node:test";
import assert from "node:assert/strict";
import { request, parse, project, collect, questions } from "./aeo.mjs";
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
test("a manual repair keeps the original question index", () => {
  assert.equal(questions("").length, project.questions.length);
  assert.deepEqual(questions("2"), [[1, project.questions[1]]]);
  for (const value of ["0", "-1", "1.1", "abc", "999"]) assert.throws(() => questions(value));
});
test("retry a transient failure only once and stop on quota errors", async () => {
  let calls = 0;
  const transient = async () => ++calls === 1 ? new Response(null, {status: 503})
    : Response.json({answer: "Example", citations: []});
  assert.equal((await collect("Exa", "answer", "test", "q", transient, 0)).text, "Example");
  assert.equal(calls, 2);
  for (const status of [402, 429, 500]) {
    calls = 0;
    const fail = async () => { calls++; return new Response(null, {status}); };
    await assert.rejects(collect("Exa", "answer", "test", "q", fail, 0), /Provider HTTP/);
    assert.equal(calls, status === 500 ? 2 : 1);
  }
});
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
