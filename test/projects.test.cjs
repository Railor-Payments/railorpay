// Businesses, projects, keys, domains and webhooks against a real Postgres (PGlite) that starts on the
// previous schema and is upgraded by the migration, the same way production is.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createHmac } = require("node:crypto");
const express = require("express"), esbuild = require("esbuild"), fs = require("fs");
const { PGlite } = require("@electric-sql/pglite"), { drizzle } = require("drizzle-orm/pglite");

const columns = table => Object.values(require("drizzle-orm").getTableColumns(table));

async function load() {
  const build = await esbuild.build({
    stdin: {
      contents: ["server/routes/apiKeys.ts", "server/routes/products.ts", "server/routes/projects.ts", "server/routes/businesses.ts", "server/routes/webhooks.ts", "server/services/webhookService.ts",
        "server/services/projectBrand.ts", "server/lib/publicHttp.ts", "shared/schema.ts", "shared/domain.ts", "shared/payAccess.ts", "railorpay/src/index.ts"].map(file => `export * from "./${file}";`).join(""),
      resolveDir: process.cwd(),
    },
    bundle: true, format: "cjs", platform: "node", packages: "external", write: false,
    plugins: [{ name: "mock", setup(b) {
      b.onResolve({ filter: /\/(db|rateLimit|paymentService|publicOrigin)\.js$/ }, a => ({ path: a.path, namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: `
        export const requireDb=()=>globalThis.testdb, db=new Proxy({},{get:(_,k)=>globalThis.testdb[k]}), pool={}, rateLimit=(_q,_s,n)=>n(),
        publicOrigin=()=>"http://localhost", createPayment=async data=>({...data,id:"demo",status:"created"});
        export const withRetry=f=>f(), executeWithRetry=f=>f(); export class CheckoutError extends Error {}` }));
    } }],
  });
  const fixture = { exports: {} };
  new Function("require", "module", "exports", build.outputFiles[0].text)(require, fixture, fixture.exports);
  return fixture.exports;
}

async function setup(t) {
  const lib = await load();
  const db = new PGlite();
  t.after(async () => { delete globalThis.testdb; await db.close(); });
  globalThis.testdb = drizzle(db);
  const loose = (table, extra = {}) => columns(table).filter(c => c.name !== "project_id").map(c => `${c.name} ${extra[c.name] ?? "varchar"}`).join(",");
  const id = "varchar primary key default gen_random_uuid()::text", now = "timestamp default now()";
  // The tables as they are before the migration, including the key that refused every delivery.
  await db.exec(`
    create type webhook_event_type as enum ('payment.succeeded','payment.failed');
    create type webhook_event_status as enum ('pending','delivered','failed');
    create table merchants (${loose(lib.merchants, { id, created_at: now, status: "varchar default 'pending'" })});
    create table merchant_profiles (${loose(lib.merchantProfiles)});
    create table treasury_balances (${loose(lib.treasuryBalances, { id })});
    create table payments (${loose(lib.payments, { id, is_test: "boolean", is_demo: "boolean" })});
    create table webhook_endpoints (id varchar primary key);
    create table webhook_subscriptions (${loose(lib.webhookSubscriptions, { id, events: "text[]", active: "boolean default true", created_at: now })});
    create table webhook_events (id ${id}, endpoint_id varchar not null references webhook_endpoints(id), event_type webhook_event_type not null, payload text not null,
      status webhook_event_status not null default 'pending', attempts int not null default 0, last_attempt timestamp, response_code int, response_body text, created_at ${now});
    insert into merchants(id,user_id,name,status,wallet_address) values ('a','ann','Ann Ltd','verified','0xaa'),('b','bob','Bob Ltd','verified','0xbb');`);
  await db.exec(fs.readFileSync("migrations/20261212_pay_catalog.sql", "utf8"));
  const old = "pay_" + "1".repeat(64);
  await db.query("insert into pay_access(merchant_id,digest,display,mode,permissions) values ('b',$1,'pay_…111111','test',array['products:read'])", [lib.digestKey?.(old) ?? require("node:crypto").createHash("sha256").update(old).digest("hex")]);
  const migration = fs.readFileSync("migrations/20261224_projects.sql", "utf8");
  await db.exec(migration);
  await db.exec(migration);

  const found = new Set();
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { const [userId, merchantId] = (req.headers.workspace ?? "").split("/"); req.session = userId ? { userId, merchantId, save: done => done() } : {}; next(); });
  lib.registerApiKeyRoutes(app);
  lib.registerProductRoutes(app);
  lib.registerProjectRoutes(app, async domain => found.has(domain) ? "dns" : null);
  lib.registerBusinessRoutes(app);
  const server = app.listen(0, "127.0.0.1");
  await require("events").once(server, "listening");
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port;
  const call = async (method, path, body, status = 200, who = "ann/a") => {
    const headers = { "content-type": "application/json", ...(who.startsWith("pay_") ? { authorization: "Bearer " + who } : { workspace: who }) };
    const response = await fetch(url + path, { method, headers, body: body && JSON.stringify(body) });
    const data = await response.json();
    assert.equal(response.status, status, `${method} ${path} ${JSON.stringify(data)}`);
    return data;
  };
  return { lib, db, call, found, url, old };
}

const keys = "/api/developers/api-keys";
const most = ["products:read", "products:write", "payments:create", "payments:read", "projects:read", "projects:write"];

test("projects, keys and domains stay inside their business and project", async t => {
  const { lib, db, call, found, url, old } = await setup(t);

  // A key made before the upgrade still works, for the whole business.
  assert.equal((await call("GET", "/api/me", undefined, 200, old)).project, null);

  const acme = await call("POST", "/api/projects", { name: "Acme", domain: "https://www.acme.com/pricing" }, 201);
  const beta = await call("POST", "/api/projects", { name: "Beta" }, 201);
  assert.equal(acme.domain, "acme.com");
  await call("POST", "/api/projects", { name: "ACME" }, 409);
  await call("POST", "/api/projects", { name: "Inside", domain: "localhost" }, 400);
  for (const [method, path, body] of [["GET", ""], ["PATCH", "", { name: "Mine" }], ["DELETE", ""], ["POST", "/verify-domain", {}]])
    await call(method, "/api/projects/" + acme.id + path, body, 404, "bob/b");
  // Signed in as Bob while pointing at Ann's business.
  await call("GET", "/api/projects", undefined, 403, "bob/a");

  const wide = (await call("POST", keys + "/create", { mode: "test", permissions: most }, 201)).key;
  const tight = (await call("POST", keys + "/create", { mode: "test", permissions: most, projectId: acme.id }, 201)).key;
  await call("POST", keys + "/create", { mode: "test", permissions: most, projectId: acme.id }, 404, "bob/b");
  await call("GET", keys, undefined, 401, tight);
  const pay = new lib.RailorPay(tight, url), all = new lib.RailorPay(wide, url);
  assert.equal((await pay.me()).project.name, "Acme");

  const made = await all.projects.create({ name: "Made by key", color: "#112233" });
  assert.equal((await call("GET", "/api/projects/" + made.id)).color, "#112233");
  await assert.rejects(pay.projects.create({ name: "No" }), /one project/);
  assert.deepEqual((await pay.projects.list()).items.map(p => p.id), [acme.id]);
  await assert.rejects(pay.projects.get(beta.id), /not found/);
  await assert.rejects(pay.projects.archive(acme.id));

  const mine = await pay.products.create({ name: "Pro", price: "29" });
  const theirs = await all.products.create({ name: "Notes", price: "5", projectId: beta.id });
  assert.equal(mine.projectId, acme.id);
  await assert.rejects(pay.products.create({ name: "x", price: "5", projectId: beta.id }), /another project/);
  await assert.rejects(pay.products.get(theirs.id), /not found/);
  await assert.rejects(pay.products.checkout(theirs.id));
  assert.equal((await pay.products.list()).items.length, 1);
  assert.equal((await all.products.list(50, 0, beta.id)).items.length, 1);
  assert.equal((await call("GET", "/api/products?mode=test")).items.length, 2);
  await call("POST", "/api/products?mode=test", { name: "x", price: "1", projectId: acme.id }, 404, "bob/b");

  // Domain proof, its limits, and what customers see.
  const live = { projectId: acme.id, isTest: false };
  assert.equal(await lib.checkoutProject(live), null);
  assert.equal((await lib.checkoutProject({ ...live, isTest: true })).domain, null);
  await assert.rejects(pay.projects.verifyDomain(acme.id), /could not find the code/);
  found.add("acme.com");
  assert.equal((await pay.projects.verifyDomain(acme.id)).verification, null);
  assert.equal((await lib.checkoutProject(live)).domain, "acme.com");
  await assert.rejects(pay.projects.update(acme.id, { name: "Other" }), /live/);
  const copy = await call("POST", "/api/projects", { name: "Copy", domain: "acme.com" }, 201, "bob/b");
  await call("POST", `/api/projects/${copy.id}/verify-domain`, {}, 409, "bob/b");
  const moved = await call("PATCH", "/api/projects/" + acme.id, { domain: "acme.io" });
  assert.equal(moved.domainVerified, false);
  assert.notEqual(moved.verification.dns.value, acme.verification.dns.value);
  assert.equal(await lib.checkoutProject(live), null);

  assert.equal((await call("DELETE", "/api/projects/" + acme.id)).keysRevoked, 1);
  await call("GET", "/api/me", undefined, 401, tight);
  assert.equal((await all.products.get(mine.id)).active, false);
  assert.equal((await db.query("select count(*)::int n from pay_projects where merchant_id='a'")).rows[0].n, 3);
});

test("one sign-in holds several businesses", async t => {
  const { call } = await setup(t);
  const second = await call("POST", "/api/businesses", { name: "Ann GmbH" }, 201);
  const list = (await call("GET", "/api/businesses")).items;
  assert.deepEqual(list.map(item => [item.name, item.verified, item.current]), [["Ann Ltd", true, true], ["Ann GmbH", false, false]]);
  await call("POST", `/api/businesses/${second.id}/open`, {});
  await call("POST", `/api/businesses/${second.id}/open`, {}, 404, "bob/b");
  await call("POST", "/api/businesses/a/open", {}, 404, "bob/b");
  await call("GET", "/api/businesses", undefined, 401, "");
  // A new business is not verified, so it cannot get a live key.
  await call("POST", keys + "/create", { mode: "live", permissions: ["payments:read"] }, 403, "ann/" + second.id);
  assert.equal((await call("GET", "/api/projects", undefined, 200, "ann/" + second.id)).items.length, 0);
  for (let i = 2; i < 10; i++) await call("POST", "/api/businesses", { name: "Company " + i }, 201);
  await call("POST", "/api/businesses", { name: "One too many" }, 409);
});

test("webhooks are signed, logged, retried and kept to their project", async t => {
  const { lib, db, call } = await setup(t);
  const before = { ...process.env };
  process.env.LOCAL_PREVIEW = "1"; process.env.NODE_ENV = "test";
  t.after(() => { process.env.LOCAL_PREVIEW = before.LOCAL_PREVIEW ?? ""; process.env.NODE_ENV = before.NODE_ENV ?? ""; });
  const got = []; let failures = 0;
  const receiver = require("http").createServer((req, res) => {
    let raw = ""; req.on("data", part => raw += part).on("end", () => {
      got.push({ path: req.url, raw, sig: req.headers["x-arc-signature"] });
      if (req.url === "/flaky" && failures++ === 0) res.statusCode = 500;
      res.end("\0done");
    });
  }).listen(0, "127.0.0.1");
  await require("events").once(receiver, "listening");
  t.after(() => receiver.close());
  const at = path => `http://127.0.0.1:${receiver.address().port}${path}`;
  const one = await call("POST", "/api/projects", { name: "One" }, 201), two = await call("POST", "/api/projects", { name: "Two" }, 201);
  const hook = (merchant, path, project, active = true) => db.query("insert into webhook_subscriptions(merchant_id,url,events,secret,active,project_id) values ($1,$2,array['payment.succeeded'],'s3cret',$3,$4)", [merchant, at(path), active, project]);
  await hook("a", "/all", null); await hook("a", "/one", one.id); await hook("a", "/two", two.id); await hook("a", "/flaky", one.id); await hook("a", "/off", null, false); await hook("b", "/bob", null);
  await db.query("insert into payments(id,merchant_id,is_test,project_id) values ('p1','a',true,$1)", [one.id]);

  await lib.dispatchWebhook("a", "payment.succeeded", { type: "payment.succeeded", data: { id: "p1", amount: "5" } });
  await lib.dispatchWebhook("a", "payment.failed", { type: "payment.failed", data: { id: "p1" } });
  for (let i = 0; i < 60 && (await db.query("select 1 from webhook_events where status='delivered'")).rows.length < 3; i++) await new Promise(done => setTimeout(done, 50));
  assert.deepEqual(got.map(item => item.path).sort(), ["/all", "/flaky", "/flaky", "/one"]);
  const body = JSON.parse(got[0].raw);
  assert.equal(body.data.projectId, one.id); assert.equal(body.data.isTest, true); assert.equal(body.type, "payment.succeeded");
  assert.equal(got[0].sig, createHmac("sha256", "s3cret").update(got[0].raw).digest("hex"));
  const [first, again] = got.filter(item => item.path === "/flaky");
  assert.equal(first.raw, again.raw);
  assert.deepEqual((await db.query("select attempts from webhook_events order by attempts")).rows.map(row => row.attempts), [1, 1, 2]);
});

test("addresses that merchants type can only reach the public internet", async t => {
  const lib = await load();
  const before = process.env.LOCAL_PREVIEW; delete process.env.LOCAL_PREVIEW;
  t.after(() => { if (before !== undefined) process.env.LOCAL_PREVIEW = before; });
  for (const address of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fe80::1", "fc00::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "2001:db8::1", "2002:7f00:1::", "64:ff9b::7f00:1", "nonsense"])
    assert.equal(lib.isPublicAddress(address), false, address);
  for (const address of ["1.1.1.1", "93.184.216.34", "2606:4700:4700::1111"]) assert.equal(lib.isPublicAddress(address), true, address);
  for (const url of ["http://acme.com/h", "https://127.0.0.1/h", "https://2130706433/", "https://[::1]/", "https://localhost/", "https://user:pw@acme.com/", "file:///etc/passwd", "acme.com"]) assert.ok(lib.publicUrlProblem(url), url);
  assert.equal(lib.publicUrlProblem("https://acme.com/hooks?x=1"), null);
  await assert.rejects(lib.publicRequest("https://127.0.0.1/"));
  for (const [typed, domain] of [["Acme.com", "acme.com"], [" https://www.acme.co.uk/a?b ", "acme.co.uk"], ["app.acme.com", "app.acme.com"], ["www.com", "www.com"], ["bücher.de", "xn--bcher-kva.de"]]) assert.equal(lib.normalizeDomain(typed), domain);
  for (const typed of ["", "acme", "localhost", "a.local", "db.internal", "1.2.3.4", "0x7f.1", "[::1]", "acme.com:8080", "u:p@acme.com", "javascript:alert(1)", "_dmarc.acme.com", "a..com", "ftp://acme.com", null, 7]) assert.equal(lib.normalizeDomain(typed), null, String(typed));
});
