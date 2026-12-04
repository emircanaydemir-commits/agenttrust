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
   published so far are in [docs/planning/prompts/](docs/planning/prompts/), one file per member;
   prompts from later tasks are added as the tasks finish.
4. **Agent instructions:** [CLAUDE.md](CLAUDE.md) and [AGENTS.md](AGENTS.md) hold the repo rules the
   assistants must follow (no secrets, test wallets only, small commits, no commit-date changes).
   [opencode.json](opencode.json) configures the docs lookup tool.
5. **Human review:** changes land through pull requests. Where possible, another team member
   reviews and tests a PR before it is merged.

**What the team did without AI:** team members made the product and scope decisions, chose the network,
pool and fee tier, and authorized every wallet action (faucets, approvals, and signing each on-chain
transaction in MetaMask). AI assistants helped implement and test changes and supported some PR reviews;
team members kept responsibility for approvals and merges. The demo video is narrated by a team member
in their own voice (no AI voiceover or TTS).

**Tools by member**

| Member | AI tools | Main areas where AI assisted |
|---|---|---|
| Emircan Aydemir | Claude Code | Repo setup, shared types, TypeScript price math, decision engine, market data, Uniswap quote adapter, `/api/analyze`, live analysis UI, Sepolia deploys and swap scripts (`docs/scripts/`), autonomous runner, PR reviews, task prompts for the team, docs |
| Enes Çeçen | Claude Code | Pre-sign revalidation, signed trade flow, autonomous status and activity log UI, Uniswap feedback (`FEEDBACK.md`), PR reviews |
| Cuma Aksoy | Google Antigravity CLI (Gemini) | Contract interfaces, PriceMath, TradeVault and SwapRouter02 adapter with tests, Sepolia fork tests, contract hooks and trade actions UI, autonomous policy functions, autonomous log store and API, demo scenes, PR reviews |
| Yılmaz Doğan | Codex (ChatGPT) | Market/Risk/Cost agents, analysis and approval UI, trade flow reducer, autonomous policy UI, README sections, demo video script, PR reviews. ImageGen: logo drafts before kickoff (not used anywhere), and after kickoff a cover image draft made from a shield sketch we supplied. The cover draft is not in the repository; if a cover image appears on the submission page, it is this AI-generated draft. |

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

Where the Uniswap integration lives (links pinned to a commit):

- [`SwapRouter02Adapter.sol` L27–L43](https://github.com/emircanaydemir-commits/agenttrust/blob/3664db0205d9dedf0dc8fb50aa64f63b21182afb/packages/foundry/contracts/adapters/SwapRouter02Adapter.sol#L27-L43):
  the swap call, `SwapRouter02.exactInputSingle` (USDC → WETH, fee 500) with the on-chain minimum output.
- [`TradeVault.sol` L120–L122](https://github.com/emircanaydemir-commits/agenttrust/blob/3664db0205d9dedf0dc8fb50aa64f63b21182afb/packages/foundry/contracts/TradeVault.sol#L120-L122)
  and [L141–L144](https://github.com/emircanaydemir-commits/agenttrust/blob/3664db0205d9dedf0dc8fb50aa64f63b21182afb/packages/foundry/contracts/TradeVault.sol#L141-L144):
  the vault computes `effectiveMinOut` from the user's limits, approves exactly `amountIn` to SwapRouter02,
  swaps, and resets the router allowance to 0. Manual (`executeBuy`) and autonomous (`executeBuyFor`) trades share this path.
- [`ISwapRouter02.sol`](https://github.com/emircanaydemir-commits/agenttrust/blob/3664db0205d9dedf0dc8fb50aa64f63b21182afb/packages/foundry/contracts/interfaces/ISwapRouter02.sol):
  the minimal SwapRouter02 interface.
- [`docs/scripts/t04-direct-swap.sh`](docs/scripts/t04-direct-swap.sh): QuoterV2 quote plus a direct
  SwapRouter02 swap with `cast`.

- [`quote.ts` L117–L131](https://github.com/emircanaydemir-commits/agenttrust/blob/3664db0205d9dedf0dc8fb50aa64f63b21182afb/packages/nextjs/lib/uniswap/quote.ts#L117-L131):
  the QuoterV2 quote, `quoteExactInputSingle` called with `eth_call` (viem `simulateContract`) on the same route
  as the swap (USDC → WETH, fee 500, `sqrtPriceLimitX96 = 0`).

## Team
Emircan Aydemir · Enes Çeçen · Cuma Aksoy · Yılmaz Doğan
