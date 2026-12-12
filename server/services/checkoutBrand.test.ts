import test from "node:test";
import assert from "node:assert/strict";
import {brandForeground, defaultBrand, parseBrand} from "../../shared/checkoutBrand.js";

test("merchant checkout preferences round-trip and invalid settings fall back to Railor Pay",()=>{
  const brand={enabled:true,color:"#1f5f49",email:"help@example.com"};
  assert.deepEqual(parseBrand(JSON.stringify(brand)),brand);
  assert.deepEqual(parseBrand(JSON.stringify({...brand,color:"blue"})),defaultBrand);
  assert.deepEqual(parseBrand("invalid"),defaultBrand);
  assert.equal(brandForeground(brand.color),"#fff");
  assert.equal(brandForeground("#fff000"),"#000");
});
