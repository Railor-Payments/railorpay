# Railor Pay Ethereum funding

The optional [funding contract](../src/RailorCctpFunding.sol) swaps Ethereum USDT for native USDC through Uniswap v3 and calls Circle TokenMessengerV2 in the same source transaction. It does not custody a balance for the merchant. The destination wallet pays the checkout after forwarding. The server verifies the merchant transfer and processing fee independently.

| Destination | Circle domain | Recipient |
| --- | --- | --- |
| Arc | 26 | Ethereum sender address on Arc |
| Base | 6 | Ethereum sender address on Base |
| Solana | 5 | USDC associated token account derived from the connected Solana owner |

Both tokens use six decimals. The client uses QuoterV2 for the 0.01% USDT/USDC pool and caps input at the quoted amount plus 0.5% slippage. Unused USDT is returned in the same transaction. The five-minute quote includes a forwarding allowance and Fast Transfer fee on the gross burn. Excess USDC delivered stays in the customer wallet. The customer must hold ETH for source gas and sufficient destination gas separately, including USDC for Arc. The contract cannot verify the Solana address derivation itself. Integrators must derive the canonical ATA and verify the wallet before calling.

A source revert rolls back the swap and burn together. Prior ERC-20 approvals can remain. The wallet can revoke them. A successful burn is irreversible even if the order expires. Never fulfill on FundingInitiated, an attestation, or a transaction hash alone. The order hash is a per-sender duplicate guard, not a merchant payment receipt. A timeout or reload requires checking the original transaction. If forwarding stalls, retain the source hash for Circle recovery and check destination balances before any further payment.

## Local verification

Run these from the railor-pay directory with Foundry 1.5 and the pinned compiler and libraries.

```sh
forge test --match-contract FundingTest
forge test --match-contract FundingForkTest --fork-url "$ETH_RPC_URL" --fork-block-number 26612975
forge script script/DeployRailorCctpFunding.s.sol --rpc-url "$ETH_RPC_URL"
node --import tsx --test server/services/cctpFunding.test.ts
```

The fork uses simulated funds and synthetic Solana recipients. It verifies Ethereum supply changes only. The deployment command above is a simulation. No public contract is included.

## Activation

Keep VITE_ETHEREUM_CCTP_FUNDING_ADDRESS empty until independent review, deployment on Ethereum chain 1 and source verification. Match the deployed runtime bytecode against the pinned hash in client/src/lib/bridge/usdtFunding.ts. Compiler, dependency and metadata changes can alter that hash. Rebuild after setting the public contract address. Verify Circle forwarding, gas budgets, interrupted sessions and final payment on each route before general release. Neither Solana-source USDT nor EURC conversion is handled by this Ethereum contract.

See [Circle forwarding](https://developers.circle.com/cctp/concepts/forwarding-service), [CCTP deployments](https://developers.circle.com/cctp/references/contract-addresses), [Circle fees](https://developers.circle.com/api-reference/cctp/all/get-burn-usdc-fees) and [Uniswap v3 deployments](https://docs.uniswap.org/contracts/v3/reference/deployments/ethereum-deployments).
