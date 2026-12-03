# AgentTrust

A multi-agent trading assistant that evaluates a USDC -> WETH buy with three specialist agents
(Market, Risk, Cost), explains the decision transparently, and executes the swap on a Uniswap
testnet only with the user's approval. The TradeVault contract enforces the user's limits on-chain.

Built for ETHGlobal **Agentic Markets** (From Scratch track). Testnet only, no real funds.

> **Built on Scaffold-ETH 2.** This repo was started from the public
> [Scaffold-ETH 2](https://github.com/scaffold-eth/scaffold-eth-2) boilerplate (Foundry flavor).
> The first commit is the unmodified template; everything after it is our work.
> Original template README: [docs/SCAFFOLD_ETH_README.md](docs/SCAFFOLD_ETH_README.md).

## Quick start

Requirements: Node 20.18+, Yarn (corepack), Git, Foundry.

```bash
yarn install
yarn chain      # terminal 1: local anvil chain
yarn deploy     # terminal 2: deploy contracts
yarn start      # terminal 3: http://localhost:3000
```

Tests: `yarn foundry:test` (contracts) · `yarn vitest` (TypeScript, in packages/nextjs).

## Docs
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

## Uniswap integration
_Links to the exact contracts and lines of code will be added here._

## Team
Emircan Aydemir · Enes Çeçen · Cuma Aksoy · Yılmaz Doğan
