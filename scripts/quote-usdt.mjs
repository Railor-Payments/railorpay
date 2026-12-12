import { createPublicClient, http, parseAbi, formatUnits } from "viem";
import { mainnet } from "viem/chains";
const client = createPublicClient({
  chain: mainnet,
  transport: http(
    process.env.ETHEREUM_RPC_URL || "https://ethereum-rpc.publicnode.com",
  ),
});
const blockNumber = await client.getBlockNumber();
async function quote(amount, input = false) {
  const fn = input ? "quoteExactInputSingle" : "quoteExactOutputSingle";
  const {
    result: [value],
  } = await client.simulateContract({
    blockNumber,
    address: "0x61fFE014bA17989E743c5F6cB21bF9697530B21e",
    abi: parseAbi([
      "function " +
        fn +
        "((address tokenIn,address tokenOut,uint256 amount,uint24 fee,uint160 limit)) returns (uint256,uint160,uint32,uint256)",
    ]),
    functionName: fn,
    args: [
      [
        "0xdAC17F958D2ee523a2206206994597C13D831ec7",
        "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
        amount,
        100,
        0n,
      ],
    ],
  });
  return value;
}
const usd = (n) => formatUnits(n, 6);
const budget = 100000000n;
const output = await quote(budget, true);
const gas = await client.getGasPrice();
console.log({
  blockNumber,
  gasGwei: formatUnits(gas, 9),
  usdcFor100Usdt: usd(output),
});
for (const [name, domain] of [
  ["Arc", 26],
  ["Base", 6],
  ["Solana", 5],
]) {
  const res = await fetch(
    "https://iris-api.circle.com/v2/burn/USDC/fees/0/" +
      domain +
      "?forward=true",
  );
  const { minimumFee, forwardFee } = (await res.json()).find(
    (x) => x.finalityThreshold === 1000,
  );
  const rate = BigInt(Math.ceil(minimumFee * 10000)),
    scale = 100000000n,
    flat = BigInt(forwardFee.high);
  const denominator = scale - rate;
  const gross = ((budget + flat) * scale + denominator - 1n) / denominator;
  const wallet = output - flat - (output * rate + scale - 1n) / scale;
  const processing = (wallet * 50n + 5000n) / 10000n;
  console.log(name, {
    circleMax: usd(gross - budget),
    usdtFor100Invoice: usd(await quote(gross)),
    budgetUsdc: usd(wallet),
    platform: usd(processing),
    merchant: usd(wallet - processing),
  });
}
