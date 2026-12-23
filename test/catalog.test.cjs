const express = require("express"),
  esbuild = require("esbuild"),
  assert = require("node:assert/strict"),
  fs = require("fs");
const { PGlite } = require("@electric-sql/pglite"),
  { drizzle } = require("drizzle-orm/pglite");
require("node:test").test(
  "pay_ lifecycle, permissions and isolated product checkouts",
  async (t) => {
    const db = new PGlite();
    t.after(async()=>{delete globalThis.testdb;await db.close()});
    globalThis.testdb = drizzle(db);
    const build = await esbuild.build({
      stdin: {
        contents:
          'export * from "./server/routes/apiKeys.ts";export * from "./server/routes/products.ts";export * from "./shared/schema.ts";export * from "./railorpay/src/index.ts";',
        resolveDir: process.cwd(),
      },
      bundle: true,
      format: "cjs",
      platform: "node",
      packages: "external",
      write: false,
      plugins: [
        {
          name: "mock",
          setup(b) {
            b.onResolve(
              {
                filter:
                  /\/(db|rateLimit|paymentService|checkoutSpec|publicOrigin)\.js$/,
              },
              (a) => ({ path: a.path, namespace: "fixture" }),
            );
            b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
              contents:
                'export const requireDb=()=>globalThis.testdb, db=new Proxy({},{get:(_,k)=>globalThis.testdb[k]}), pool={}, rateLimit=(_q,_s,n)=>n(),publicOrigin=()=>"http://localhost",createPayment=async data=>({...data,id:"demo",status:"created"});export class CheckoutError extends Error {}',
            }));
          },
        },
      ],
    });
    const fixture = { exports: {} };
    new Function("require", "module", "exports", build.outputFiles[0].text)(
      require,
      fixture,
      fixture.exports,
    );
    const {
      merchants,
      registerApiKeyRoutes,
      registerProductRoutes,
      RailorPay,
    } = fixture.exports;
    const cols = Object.values(
      require("drizzle-orm").getTableColumns(merchants),
    ).map((c) => c.name + " varchar" + (c.name === "id" ? " primary key" : ""));
    await db.exec(
      "create table merchants (" +
        cols.join(",") +
        ");insert into merchants(id,user_id,status,wallet_address) values ('a','a','verified','wallet'),('b','b','verified','wallet2');",
    );
    await db.exec("create table payments (id varchar primary key, created_at timestamp);create table webhook_endpoints (id varchar primary key);create table webhook_subscriptions (id varchar primary key);create table webhook_events (endpoint_id varchar references webhook_endpoints(id), event_type text, created_at timestamp);");
    for (const file of ["20261212_pay_catalog.sql", "20261224_projects.sql"])
      await db.exec(fs.readFileSync("migrations/" + file, "utf8"));
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
      req.session = {
        merchantId: req.headers.workspace,
        userId: req.headers.workspace,
      };
      next();
    });
    registerApiKeyRoutes(app);
    registerProductRoutes(app);
    const server = app.listen(0, "127.0.0.1");
    await require("events").once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port;
    try {
      const path = "/api/developers/api-keys";
      const access = {
        mode: "test",
        permissions: ["products:read", "products:write", "payments:create"],
      };
      async function call(
        method,
        path,
        body,
        status,
        workspace = "a",
        key = "",
      ) {
        const r = await fetch(url + path, {
          method,
          headers: {
            workspace,
            Authorization: "Bearer " + key,
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        });
        const data = await r.json();
        assert.equal(
          r.status,
          status,
          method + " " + path + " " + (data.error ?? ""),
        );
        return data;
      }
      const { key, id: keyId } = await call("POST", path + "/create", access, 201);
      assert.match(key, /^pay_[0-9a-f]{64}$/);
      assert(
        !JSON.stringify(await call("GET", path, undefined, 200)).includes(key),
      );
      const { key: key2 } = await call(
        "POST",
        path + "/create",
        access,
        201,
        "b",
      );

      const pay = new RailorPay(key, url);
      await call(
        "POST",
        "/api/products",
        {
          name: "test",
          price: "1",
          destination: "USDC_SOLANA",
          solanaWallet: "unapproved",
        },
        403,
        "a",
        key,
      );
      const item = await pay.products.create({
        name: "Studio",
        price: "12.123456",
        destination: "USDC_BASE",
      });
      assert.equal((await pay.products.list()).items.length, 1);
      const endpoint = "/api/products/" + item.id;
      await call("GET", endpoint, undefined, 404, "b", key2);
      assert.equal(
        (await pay.products.checkout(item.id, { quantity: 3 })).amount,
        "36.370368",
      );
      await call("POST", endpoint + "/checkout", { price: "0" }, 400, "a", key);
      await pay.products.update(item.id, { name: "New" });
      assert.equal((await pay.products.get(item.id)).price, "12.123456");
      await pay.products.archive(item.id);
      await call("POST", endpoint + "/checkout", {}, 404, "a", key);
      await call("PATCH", path + "/" + keyId, { permissions: ["products:read"] }, 404, "b");
      await call("PATCH", path + "/" + keyId, { permissions: ["products:read"] }, 200);
      await call("POST", "/api/products", {}, 403, "a", key);
      await call("POST", endpoint + "/checkout", {}, 403, "a", key);
      await call("DELETE", path + "/" + keyId, undefined, 404, "b");
      await call("DELETE", path + "/" + keyId, undefined, 200);
      await call("GET", endpoint, undefined, 401, "a", key);
      const live = await call(
        "POST",
        path + "/create",
        { ...access, mode: "live" },
        201,
      );
      await call("GET", endpoint, undefined, 404, "a", live.key);
    } finally {
      server.close();


    }
  },
);
