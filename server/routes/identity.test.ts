import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import session from "express-session";
import { once } from "node:events";

test("email codes are scoped to the requesting browser and expire on use", async t => {
  process.env.DATABASE_URL="postgres://localhost/unit_test";
  process.env.RESEND_API_KEY="test-only";
  const {registerIdentityRoutes} = await import("./identity.js");
  const {storage} = await import("../storage.js");
  const app=express();
  app.use(express.json(), session({secret:"isolated-unit-test",resave:false,saveUninitialized:false}));
  registerIdentityRoutes(app);
  app.get("/workspace",(req,res)=>res.json({merchant:req.session.merchantId}));
  const server=app.listen(0,"127.0.0.1");
  t.after(()=>{server.close()});
  await once(server,"listening");
  const address=server.address();
  assert.ok(address && typeof address==="object");
  const base="http://127.0.0.1:"+address.port;
  const local=globalThis.fetch;
  let code="";
  t.mock.method(globalThis,"fetch",async (url:string,opts:RequestInit)=>{
    assert.equal(new URL(url).host,"api.resend.com");
    code=JSON.parse(String(opts.body)).text.match(/\d{8}/)[0];
    return Response.json({id:"test"});
  });
  t.mock.method(storage,"getUserByEmail",async (email:string)=>{
    assert.equal(email,"test@example.com");
    return {id:"user",password:"verified-email"};
  });
  t.mock.method(storage,"getMerchantByUserId",async ()=>({id:"shop",userId:"user"}));
  const post=(path:string,body:object,cookie="")=>local(base+"/api/auth/email"+path,{
    method:"POST",body:JSON.stringify(body),headers:{"content-type":"application/json",cookie}
  });
  const start=await post("",{email:"Test@example.com"});
  assert.equal(start.status,200);
  assert.match(code,/^\d{8}$/);
  const cookie=start.headers.get("set-cookie")!.split(";")[0];
  assert.equal((await post("/verify",{code})).status,400);
  assert.equal((await post("/verify",{code:"00000000"},cookie)).status,400);
  const verified=await post("/verify",{code},cookie);
  assert.equal(verified.status,200);
  const next=verified.headers.get("set-cookie")!.split(";")[0];
  assert.notEqual(next,cookie);
  assert.deepEqual(await (await local(base+"/workspace",{headers:{cookie:next}})).json(),{merchant:"shop"});
  assert.equal((await post("/verify",{code},cookie)).status,400);
});
