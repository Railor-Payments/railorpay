import { strict as assert } from "node:assert";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { estimateFees } from "./feeEstimate";
import { payResources } from "./payResources";
import { AI_SETUP_PROMPT } from "./aiSetupPrompt";
import { sdk } from "../../../shared/sdk";

test("resource paths are unique and all linked article and documentation anchors exist", () => {
  const paths = new Set(payResources.map(r => r.path));
  const docs = readFileSync(new URL("./pay-guides.md", import.meta.url), "utf8");
  assert.equal(paths.size, 12);
  assert.equal(paths.size, payResources.length);
  for (const article of payResources) {
    assert.match(article.path, /^\/(compare|guides|tools)\/[a-z-]+$/);
    assert.ok(article.sections.length >= 2);
    assert.ok(article.links.length);
    if (article.path.startsWith("/compare/")) assert.ok(article.links.some(link => link.href.startsWith("https://")));
    for (const {href} of article.links) {
      if (href.startsWith("/docs#")) assert.ok(docs.includes("{#" + href.split("#")[1] + "}"), href);
      else assert.ok(href === "/pricing" || href.startsWith("https://") || paths.has(href), href);
    }
  }
});

test("fee estimates preserve six-decimal rounding on individual orders before multiplying", () => {
  assert.deepEqual(estimateFees("100", "100"), {
    perPayment: "0.50", perReceipt: "99.50", gross: "10,000.00", fees: "50.00", total: "9,950.00",
  });
  assert.equal(estimateFees("0.0001", "100")?.fees, "0.0001");
  assert.equal(estimateFees("0.000099", "100")?.fees, "0.00");
  assert.equal(estimateFees("100000000000.000001", "999999")?.gross, "99,999,900,000,000,000.999999");
});

test("invalid amounts, excess precision and non-integer counts have no estimated proceeds", () => {
  for (const amount of ["", "-1", "1e3", "0.", "0.0000001", "1000000000000"]) {
    assert.equal(estimateFees(amount, "1"), null);
  }
  for (const count of ["", "0", "-2", "1000000", "1.5"]) assert.equal(estimateFees("100", count), null);
});

test("the docs carry the same setup prompt and SDK version as the product, and the files exist", () => {
  const docs = readFileSync(new URL("./pay-guides.md", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  assert.ok(docs.includes("```text\n" + AI_SETUP_PROMPT + "\n```"));
  for (const { file, install } of [sdk.node, sdk.python]) {
    assert.ok(docs.includes(install), install);
    assert.ok(existsSync(new URL("../../../public" + file, import.meta.url)), file);
  }
});
