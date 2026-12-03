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
- [docs/planning/](docs/planning/) — task plan, day plan and AI prompts

## Use of AI tools

We used AI coding assistants throughout the project, in a spec-driven way. The team wrote the specs,
split the work into numbered tasks (T01, T02, …) and reviewed every change. The AI tools helped
write the code, tests and docs for each task.

**How we directed the AI**

1. **Specs (team-written):** [docs/SCOPE.md](docs/SCOPE.md) (product rules) and
   [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (file layout, types, contract interface, price math).
2. **Task plan:** [docs/planning/TASKS.md](docs/planning/TASKS.md) assigns each task to a team member and
   lists the files it may touch, the steps, the required test and the evidence.
   [docs/planning/DAY_PLAN.md](docs/planning/DAY_PLAN.md) is the schedule.
3. **Prompts:** each member gave their AI assistant a prompt built from the task entry. The prompts
   are collected in [docs/planning/prompts/](docs/planning/prompts/).
4. **Agent instructions:** [CLAUDE.md](CLAUDE.md) and [AGENTS.md](AGENTS.md) hold the repo rules the
   assistants must follow (no secrets, test wallets only, small commits, no commit-date changes).
   [opencode.json](opencode.json) configures the docs lookup tool.
5. **Human review:** changes land through pull requests. Where possible, another team member
   reviews and tests a PR before it is merged.

**What the team did without AI:** product idea and scope decisions, the choice of network, pool and fee
tier, all wallet actions (faucets, approvals, signing every on-chain transaction in MetaMask) and PR
reviews. The demo video is narrated by a team member in their own voice (no AI voiceover).

**Tools by member**

| Member | AI tools | Main areas where AI assisted |
|---|---|---|
| Emircan Aydemir | Claude Code | Repo setup, shared types, decision engine, market data, Uniswap quote adapter, `/api/analyze`, Sepolia deploy and swap scripts (`docs/scripts/`), docs |
| Enes Çeçen | _to be filled_ | _to be filled_ |
| Cuma Aksoy | _to be filled_ | _to be filled_ |
| Yılmaz Doğan | _to be filled_ | _to be filled_ |

## Pre-hackathon planning disclosure

Before hacking started (Dec 3, 20:00 TRT) our team wrote **planning documents only**:

- Product scope and rules → [docs/SCOPE.md](docs/SCOPE.md)
- Architecture plan → [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). It includes draft TypeScript type
  definitions, a draft `ITradeVault` interface and the price-math formulas.
- A task plan → [docs/planning/TASKS.md](docs/planning/TASKS.md) and a day-by-day plan →
  [docs/planning/DAY_PLAN.md](docs/planning/DAY_PLAN.md). Added to the repo on Dec 4 unchanged, so the
  full planning record is public (see [Use of AI tools](#use-of-ai-tools)).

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
_Testnet deployment addresses and sample transactions will be added after verification._

## Uniswap integration

The testnet route is Ethereum Sepolia, Uniswap v3, USDC/WETH, fee tier 500 (0.05%).
QuoterV2 returns the quote using `quoteExactInputSingle` and SwapRouter02 executes the swap using
`exactInputSingle`. For verified contract addresses, see [Uniswap notes](docs/UNISWAP_NOTES.md).

Example direct swap of 5 USDC for 105629651493323 wei WETH on Sepolia:
[USDC approval](https://sepolia.etherscan.io/tx/0xba6a68cc9ef353adff4231c4326d9c910f1be142068723ad7a5ff213f8e4c65f) and
[swap](https://sepolia.etherscan.io/tx/0xde94e5dd6e22f0bb55ddf42449d6465e2b9767465834ed5e3e4ae818ac3b702d).
The Sepolia test pool quoted approximately 47,000 USDC per ETH. That reflects testnet liquidity and
can differ substantially from the market price.

Where the Uniswap integration lives (links pinned to a commit):

- [`SwapRouter02Adapter.sol` L27–L43](https://github.com/emircanaydemir-commits/agenttrust/blob/56bc126776ef85b7e0d77ee12f95a19ef517b136/packages/foundry/contracts/adapters/SwapRouter02Adapter.sol#L27-L43):
  the swap call, `SwapRouter02.exactInputSingle` (USDC → WETH, fee 500) with the on-chain minimum output.
- [`TradeVault.sol` L84–L86](https://github.com/emircanaydemir-commits/agenttrust/blob/56bc126776ef85b7e0d77ee12f95a19ef517b136/packages/foundry/contracts/TradeVault.sol#L84-L86)
  and [L105–L107](https://github.com/emircanaydemir-commits/agenttrust/blob/56bc126776ef85b7e0d77ee12f95a19ef517b136/packages/foundry/contracts/TradeVault.sol#L105-L107):
  the vault computes `effectiveMinOut` from the user's limits and passes it to the Uniswap swap.
- [`ISwapRouter02.sol`](https://github.com/emircanaydemir-commits/agenttrust/blob/56bc126776ef85b7e0d77ee12f95a19ef517b136/packages/foundry/contracts/interfaces/ISwapRouter02.sol):
  the minimal SwapRouter02 interface.
- [`docs/scripts/t04-direct-swap.sh`](docs/scripts/t04-direct-swap.sh): QuoterV2 quote plus a direct
  SwapRouter02 swap with `cast`.

_The QuoterV2 quote adapter (`packages/nextjs/lib/uniswap/quote.ts`) will be linked here once it is merged._

## Team
Emircan Aydemir · Enes Çeçen · Cuma Aksoy · Yılmaz Doğan
