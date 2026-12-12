import { parseAbi, parseUnits, keccak256, stringToHex, zeroHash, toHex, type Address, type Hex, type PublicClient } from "viem";
import { solanaMint } from "@shared/settlement";

export const runtimeHash="0x2410916198df42b3229a10b8e48a96c671f45e63e88ec14035eb232e37dd4ec2";
export const usdt="0xdAC17F958D2ee523a2206206994597C13D831ec7";
const usdc="0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
const quoter="0x61fFE014bA17989E743c5F6cB21bF9697530B21e";
export const gatewayAbi=parseAbi([
  "function initiated(address,bytes32) view returns (bool)",
  "function fund((bytes32 order,uint32 domain,bytes32 solanaOwner,bytes32 solanaAta,uint256 minimumUsdc,uint256 maxBridgeFee,uint256 maxUsdt,uint256 deadline) f)",
  "event FundingInitiated(bytes32 indexed order,address indexed payer,uint32 indexed domain,bytes32 recipient,uint256 spentUsdt,uint256 burnedUsdc,uint256 maxFee)"
]);
export const approvalAbi=parseAbi(["function approve(address,uint256)","function allowance(address,address) view returns (uint256)"]);
const quoterAbi=parseAbi(["function quoteExactOutputSingle((address tokenIn,address tokenOut,uint256 amount,uint24 fee,uint160 sqrtPriceLimitX96)) returns (uint256,uint160,uint32,uint256)"]);

export function fundingDomain(chainId:number){
  if(chainId===5042)return 26;
  if(chainId===8453)return 6;
  if(chainId===101)return 5;
  throw new Error("Unknown mainnet destination.");
}

// Protocol bps apply to the entire burn, including the forwarding allowance.
export function burnQuote(net: bigint,bps:number,forward:number) {
  if(net<=BigInt(0)||!Number.isSafeInteger(forward)||forward<=0||!Number.isFinite(bps)||bps<0||bps>=10000)
    throw new Error("Invalid Circle fee response.");
  const scale=BigInt(100000000);
  const divisor=scale-BigInt(Math.ceil(bps*10000));
  return ((net+BigInt(forward))*scale+divisor-BigInt(1))/divisor;
}

export async function fundingQuote(client:PublicClient, gateway:Address, payer:Address,id:string,chainId:number,amount:string) {
  const domain=fundingDomain(chainId);
  if(domain!==5 && await client.getCode({address:payer}))throw new Error("Use a regular wallet you control on both networks.");
  const code=await client.getCode({address:gateway});
  if(!code || keccak256(code)!==runtimeHash)throw new Error("Unverified Railor Pay funding contract.");
  const order=keccak256(stringToHex("railorpay:"+id));
  if(await client.readContract({address:gateway,abi:gatewayAbi,functionName:"initiated",args:[payer,order]}))
    throw new Error("Already funded. Check the original transfer and pay using your destination balance.");
  let solanaOwner:Hex=zeroHash,solanaAta:Hex=zeroHash;
  let recipient:string=payer;
  if(domain===5){
    const {solanaSource}=await import("./solanaSource");
    recipient=(await solanaSource(false)).owner;
    const {Buffer}=await import("buffer");
    globalThis.Buffer??=Buffer;
    const {PublicKey}=await import("@solana/web3.js");
    const {getAssociatedTokenAddressSync}=await import("@solana/spl-token");
    const owner=new PublicKey(recipient);
    solanaOwner=toHex(owner.toBytes());
    solanaAta=toHex(getAssociatedTokenAddressSync(new PublicKey(solanaMint(false)),owner).toBytes());
  }
  const response=await fetch("https://iris-api.circle.com/v2/burn/USDC/fees/0/"+domain+"?forward=true",{cache:"no-store"});
  if(!response.ok)throw new Error("Circle fees unavailable.");
  const rates=await response.json();
  const rate=Array.isArray(rates)?rates.find(r=>r.finalityThreshold===1000):null;
  if(!rate?.forwardFee?.high)throw new Error("Fast forwarding unavailable.");
  const minimumUsdc=parseUnits(amount,6);
  const burn=burnQuote(minimumUsdc,rate.minimumFee,rate.forwardFee.high);
  const {result:[price]}=await client.simulateContract({address:quoter,abi:quoterAbi,functionName:"quoteExactOutputSingle",
    args:[{tokenIn:usdt,tokenOut:usdc,amount:burn,fee:100,sqrtPriceLimitX96:BigInt(0)}]});
  const maxUsdt=(price*BigInt(10050)+BigInt(9999))/BigInt(10000);
  const deadline=BigInt(Math.floor(Date.now()/1000)+300);
  return {price,recipient,request:{order,domain,solanaOwner,solanaAta,minimumUsdc,maxBridgeFee:burn-minimumUsdc,maxUsdt,deadline}};
}
