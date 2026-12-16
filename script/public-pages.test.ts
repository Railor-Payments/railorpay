// Run with node --import tsx --test script/public-pages.test.ts after vite build.
import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import express from "express";
import { serveStatic } from "../server/static";
import { payResources } from "../client/src/lib/payResources";

test("every public page is readable without JS and negotiates equivalent Markdown", async t => {
  const app = express();
  serveStatic(app);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => { server.close(); });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = "http://127.0.0.1:" + address.port;
  const origin = "https://pay.railor.xyz";
  const get = async (url: string, accept = "text/html") => {
    const response = await fetch(base + url, {headers:{accept}});
    assert.equal(response.status, 200, url);
    return {type: response.headers.get("content-type") || "", body: await response.text()};
  };

  const robots = await get("/robots.txt");
  assert.match(robots.type, /text\/plain/);
  assert.ok(robots.body.includes("Sitemap: " + origin + "/sitemap.xml"));
  const sitemap = await get("/sitemap.xml");
  assert.match(sitemap.type, /xml/);
  const urls = [...sitemap.body.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]).sort();
  const paths = ["/", "/docs", "/pricing", "/legal/privacy", "/legal/terms", "/legal/refunds", ...payResources.map(p => p.path)];
  assert.deepEqual(urls, paths.map(p => origin + p).sort());
  const llms = (await get("/llms.txt")).body;
  const titles = new Set<string>();
  for (const path of paths) {
    const {type, body} = await get(path);
    assert.match(type, /text\/html/);
    assert.ok(body.includes('<link rel="canonical" href="' + origin + path + '">'), path);
    const root = body.split('<div id="root">')[1];
    assert.match(root, /<h1[ >]/, path);
    const title = body.match(/<title>([^<]*)<\/title>/);
    assert.ok(title);
    titles.add(title[1]);
    const schema = body.match(/<script type="application\/ld\+json">(.*?)<\/script>/);
    assert.ok(schema);
    assert.equal(JSON.parse(schema[1])["@graph"][1].url, origin + path);
    const md = (path === "/" ? "/index" : path) + ".md";
    assert.ok(llms.includes(origin + md));
    assert.ok(body.includes('type="text/markdown" href="' + origin + md + '"'));
    const direct = await get(md);
    assert.match(direct.type, /text\/markdown/);
    assert.match(direct.body, /^# /);
    assert.equal((await get(path, "text/markdown")).body, direct.body);
    if (path === "/pricing") assert.ok(root.includes("0.5%") && root.includes("99.50"));
    if (path === "/docs") assert.ok(root.includes("RAILOR_PAY_SECRET_KEY") && root.includes("verify-webhook"));
  }
  assert.equal(titles.size, paths.length);
  for (const path of ["/dashboard", "/admin/aeo", "/checkout/example", "/login"]) {
    const { body } = await get(path);
    assert.ok(body.includes("noindex,nofollow"));
    assert.ok(body.includes('<div id="root"></div>'));
    assert.ok(!body.includes('rel="canonical"'));
  }
});
