# AgentTrust

## What it does

AgentTrust evaluates USDC-to-WETH buys on Ethereum Sepolia. Its live analysis combines CoinGecko
market data with a Uniswap v3 QuoterV2 quote. The Market, Risk, and Cost agents show their votes,
measurements, and reasons before the user signs. TradeVault enforces the user's price and execution
limits onchain and routes the swap through SwapRouter02.

Built for ETHGlobal **Agentic Markets** (From Scratch track). Testnet only, no real funds.

> **Built on Scaffold-ETH 2.** This repo was started from the public
> [Scaffold-ETH 2](https://github.com/scaffold-eth/scaffold-eth-2) boilerplate (Foundry flavor).
> The first commit is the unmodified template; everything after it is our work.
> Original template README: [docs/SCAFFOLD_ETH_README.md](docs/SCAFFOLD_ETH_README.md).

## How it works

1. The user sets a USDC amount, maximum buy price, risk profile, and slippage limit. The interface shows the CoinGecko market price separately from the Sepolia pool quote.
2. The decision engine requires Risk and Cost approval. In manual mode, a Market `NO` or `ABSTAIN` requires explicit acknowledgment. Missing, stale, or invalid data prevents a proposal.
3. In manual mode, the user reviews the exact quote and minimum output, approves USDC as needed, and signs the swap. TradeVault enforces the minimum output and deadline.
4. Autonomous mode uses a separate onchain policy with an authorized agent, expiry, per-trade and daily spending limits, and price and slippage caps. It also requires a Market `YES` vote. The user can revoke the policy to remove future agent authority. This mode requires a deployment that supports agent policies.

## Run locally

Requirements: Node 22.13+, Yarn (Corepack), Git, Foundry.

```bash
yarn install
yarn chain      # terminal 1: local anvil chain
yarn deploy     # terminal 2: deploy contracts
yarn start      # terminal 3: http://localhost:3000
```

Tests: `yarn foundry:test` (contracts) · `yarn vitest` (TypeScript, in packages/nextjs).

## Run the autonomous runner

Run the process locally from the repo root. Give the agent a policy on `/autonomous`, then keep its
test-wallet configuration in the untracked `packages/nextjs/.env.local`. In addition to the app's
network and Uniswap settings, configure these runner variables:

- `AGENT_PRIVATE_KEY` — dedicated test agent wallet key.
- `RUNNER_USER` — wallet address that owns the onchain policy.
- `RUNNER_RISK_PROFILE` — risk profile used for autonomous analysis.
- `RUNNER_AMOUNT_USDC6` — runner-side per-trade amount cap in raw six-decimal USDC units.
- `MAX_TRADES_PER_RUN` — maximum trades before the runner exits.
- `POLL_INTERVAL_S`, `COOLDOWN_S` — polling interval and cooldown in seconds.

```bash
yarn runner
yarn runner --once
```

The first command polls until the trade cap is reached or you stop it. The second runs one round,
which can submit a trade if the policy and agent votes allow it. The agent wallet holds test ETH for
gas only. USDC comes from the user and WETH goes directly to them. TradeVault enforces the policy
limits onchain.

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
| TradeVault (current: manual + autonomous mode, verified source) | [`0x2EC3A3051b8B9aC488d145a0B8c8Da100318Ec97`](https://sepolia.etherscan.io/address/0x2EC3A3051b8B9aC488d145a0B8c8Da100318Ec97#code) ([deploy tx](https://sepolia.etherscan.io/tx/0xfbc1758473b2d236c8b60996e74dfa35bad897ad026c2b2206968282c432cdca)) |
| TradeVault (first version: manual mode only, verified source) | [`0xe33684C72188C0FFBc200E8a26e1bd9Fee2c69A1`](https://sepolia.etherscan.io/address/0xe33684C72188C0FFBc200E8a26e1bd9Fee2c69A1#code) |
| Deploy script | [`packages/foundry/script/DeployTradeVault.s.sol`](packages/foundry/script/DeployTradeVault.s.sol) |
| Sample swap through the first TradeVault | [`executeBuy` tx](https://sepolia.etherscan.io/tx/0xab3a1f7ca7faa30a4b0bf98f1c1307c98526a0877509a47f4c504eb091bc4d1a): 5 USDC → 0.000105629376618897 WETH; on-chain minimum 0.000104573082852709 WETH (quote − 1%) |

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
