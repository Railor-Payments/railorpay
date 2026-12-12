// Load the same Arc profile before ESM imports in dev, build and production.
const {config} = require("dotenv");
config();
const {spawnSync} = require("node:child_process");
const commands = {
  dev: ["--import","tsx","server/index.ts"],
  build: ["--import","tsx","script/build.ts"],
  start: ["dist/index.cjs"],
};
const mode = process.argv[2];
if (!Object.hasOwn(commands,mode)) throw new Error("Expected dev, build or start");
const env = {...process.env, NODE_ENV:mode==="dev"?"development":"production"};
const settings = {
  ARC_CHAIN_ID:"5042",
  ARC_RPC_URL:process.env.ARC_MAINNET_RPC_URL || "https://rpc.mainnet.arc.io",
  ARC_EXPLORER_URL:"https://explorer.arc.io",
  USDC_TOKEN_ADDRESS:"0x3600000000000000000000000000000000000000",
  EURC_TOKEN_ADDRESS:"0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1",
  USYC_TOKEN_ADDRESS:"0x8a5D989Bbb96929F689B0200f435f53dA42bF490",
  TELLER:"0x51A8CE47dC08ba5CD19c7aa84EA6fD6664f60f9b",
  MERCHANT_BADGE_ADDRESS:env.MAINNET_MERCHANT_BADGE_ADDRESS || "",
  INVOICE_PAYMENT_PROOF_ADDRESS:env.MAINNET_INVOICE_PAYMENT_PROOF_ADDRESS || "",
  PAYMENT_REGISTRY_ADDRESS:env.MAINNET_PAYMENT_REGISTRY_ADDRESS || "",
};
for (const [name,value] of Object.entries(settings)) {
  env[name]=value;
  env["VITE_"+name]=value;
}
env.VITE_ARC_RPC_URL="https://rpc.mainnet.arc.io";
const result=spawnSync(process.execPath,commands[mode],{stdio:"inherit",env});
if(result.error) throw result.error;
process.exitCode=result.status ?? 1;
