# AgentTrust

## What it does

A multi-agent trading assistant that evaluates a USDC -> WETH buy with three specialist agents
(Market, Risk, Cost), explains the decision transparently, and executes the swap on a Uniswap
testnet only with the user's approval. The TradeVault contract enforces the user's limits on-chain.

Built for ETHGlobal **Agentic Markets** (From Scratch track). Testnet only, no real funds.

> **Built on Scaffold-ETH 2.** This repo was started from the public
> [Scaffold-ETH 2](https://github.com/scaffold-eth/scaffold-eth-2) boilerplate (Foundry flavor).
> The first commit is the unmodified template; everything after it is our work.
> Original template README: [docs/SCAFFOLD_ETH_README.md](docs/SCAFFOLD_ETH_README.md).

## How it works

1. The user sets a USDC amount, maximum buy price, risk profile, and slippage limit.
2. Market, Risk, and Cost vote on the analysis. Risk and Cost must both approve a proposal.
3. The user reviews the quote and minimum output before signing. TradeVault checks the user's limits on-chain.

## Run locally

Requirements: Node 22.13+, Yarn (Corepack), Git, Foundry.

```bash
yarn install
yarn chain      # terminal 1: local anvil chain
yarn deploy     # terminal 2: deploy contracts
yarn start      # terminal 3: http://localhost:3000
```

Tests: `yarn foundry:test` (contracts) · `yarn vitest` (TypeScript, in packages/nextjs).

## Architecture

- The Next.js interface collects trade conditions and shows analysis and transaction results.
- The TypeScript analysis layer combines the agent votes with deterministic decision rules.
- The Foundry contracts enforce price, slippage, and deadline constraints.

- [docs/SCOPE.md](docs/SCOPE.md) — product scope and rules
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — architecture
- [FEEDBACK.md](FEEDBACK.md) — Uniswap developer feedback

## Pre-hackathon planning disclosure

Before hacking started (Dec 3, 20:00 TRT) our team wrote **planning documents only**:

- Product scope and rules → [docs/SCOPE.md](docs/SCOPE.md)
- Architecture plan → [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). It includes draft TypeScript type
  definitions, a draft `ITradeVault` interface and the price-math formulas.
- A task / time plan (not in this repo).

We also prepared, without writing project code:

- Dev environment setup, plus a throwaway Scaffold-ETH 2 setup rehearsal that was deleted; nothing from it
  was reused or committed.
- Read-only testnet research to choose the network and fee tier: official Uniswap and USDC addresses,
  pool liquidity and QuoterV2 quotes, checked with read-only calls only (no transactions sent).
- Draft `cast` CLI command notes (quote / approve / swap). These were not committed; they became
  `docs/UNISWAP_NOTES.md` after kickoff.
- Rough AgentTrust logo drafts (PNG, first draft ~19:53 TRT). These are **not used** in the project; any logo
  in the final submission is made after kickoff and appears in the commit history.

No repository, contract implementation, UI, tests or other project code existed before kickoff.
The two drafted files (`packages/nextjs/lib/types.ts`, `packages/foundry/contracts/interfaces/ITradeVault.sol`)
were added on day 1 from the architecture doc, as the commit history shows. Everything else was written
during the event. The first commit is the unmodified Scaffold-ETH 2 template (Dec 3, 20:04 TRT).

## Deployed contracts

`yarn deploy` deploys the local TradeVault, mock USDC, mock WETH, and mock router to Anvil.

**Ethereum Sepolia** (Uniswap v3 route: USDC → WETH, fee 500, SwapRouter02):

| | |
|---|---|
| TradeVault (verified source) | [`0xe33684C72188C0FFBc200E8a26e1bd9Fee2c69A1`](https://sepolia.etherscan.io/address/0xe33684C72188C0FFBc200E8a26e1bd9Fee2c69A1#code) |
| Deploy script | [`packages/foundry/script/DeployTradeVault.s.sol`](packages/foundry/script/DeployTradeVault.s.sol) |
| Sample swap through TradeVault | [`executeBuy` tx](https://sepolia.etherscan.io/tx/0xab3a1f7ca7faa30a4b0bf98f1c1307c98526a0877509a47f4c504eb091bc4d1a): 5 USDC → 0.000105629376618897 WETH; on-chain minimum 0.000104573082852709 WETH (quote − 1%) |

The Sepolia test pool prices ETH at about 47,000 USDC. That is a testnet value, not the market price.
For the sample swap the max price was set 2% above the fresh quote, and TradeVault checked the price floor, slippage, deadline and request ID on-chain.

## Uniswap integration

The testnet route is Ethereum Sepolia, Uniswap v3, USDC/WETH, fee tier 500 (0.05%).
QuoterV2 returns the quote using `quoteExactInputSingle` and SwapRouter02 executes the swap using
`exactInputSingle`. For verified contract addresses, see [Uniswap notes](docs/UNISWAP_NOTES.md).

Example direct swap of 5 USDC for 105629651493323 wei WETH on Sepolia:
[USDC approval](https://sepolia.etherscan.io/tx/0xba6a68cc9ef353adff4231c4326d9c910f1be142068723ad7a5ff213f8e4c65f) and
[swap](https://sepolia.etherscan.io/tx/0xde94e5dd6e22f0bb55ddf42449d6465e2b9767465834ed5e3e4ae818ac3b702d).
The Sepolia test pool quoted approximately 47,000 USDC per ETH. That reflects testnet liquidity and
can differ substantially from the market price.

_Links to the exact contracts and lines of code will be added here._

## Team
Emircan Aydemir · Enes Çeçen · Cuma Aksoy · Yılmaz Doğan
