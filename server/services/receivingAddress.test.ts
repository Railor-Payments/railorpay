import assert from "node:assert/strict";
import test from "node:test";
import { parseReceivingAddress } from "../../shared/receivingAddress.js";

test("accepts a pasted address and returns its checksum without a connected wallet", () => {
  const address = "0x52908400098527886E0F7030069857D2E4169EE7";
  assert.equal(parseReceivingAddress(" " + address.toLowerCase() + " "), address);
  assert.equal(parseReceivingAddress(address), address);
});

test("rejects a bad checksum, zero address, malformed input and non-address data", () => {
  for (const value of [
    "0x52908400098527886e0F7030069857D2E4169EE7",
    "0x" + "0".repeat(40), "0x123", "0x" + "ab".repeat(32), "example.eth", null, {},
  ]) assert.equal(parseReceivingAddress(value), null);
});
