# AgentTrust

## What it does

AgentTrust evaluates USDC-to-WETH buys on Ethereum Sepolia. Its live analysis combines CoinGecko
market data with a Uniswap v3 QuoterV2 quote. The Market, Risk, and Cost agents show their votes,
measurements, and reasons before the user signs. TradeVault enforces the user's price and execution
limits onchain and routes the swap through SwapRouter02.

Built for ETHGlobal **Agentic Markets** (From Scratch track). Testnet only, no real funds.

**Live demo:** <https://agenttrust-psi.vercel.app> (Ethereum Sepolia). The site opens with an animated
landing page that introduces the agents and the trade flow. Manual trade analysis and signing are at
`/manual`, agent policies and the browser agent are at `/autonomous`, and confirmed TradeVault buys
for your wallet are at `/history`. Yılmaz Doğan used OpenAI ImageGen to create the
initial visual concepts for the landing page.

> **Built on Scaffold-ETH 2.** This repo was started from the public
> [Scaffold-ETH 2](https://github.com/scaffold-eth/scaffold-eth-2) boilerplate (Foundry flavor).
> The first commit is the unmodified template; everything after it is our work.
> Original template README: [docs/SCAFFOLD_ETH_README.md](docs/SCAFFOLD_ETH_README.md).

## Screenshots

All screenshots show live Sepolia data from 6 December 2026. Nothing in them is simulated.

**Landing page**

![Landing page: three agents review every trade](docs/screenshots/landing.png)

**Manual: proposed.** All three agents said yes: ETH had moved 4.99% in 24 hours, inside the Market limit,
and the 24-hour range fit the high risk profile.

![Manual analysis ending in PROPOSED with three yes votes](docs/screenshots/manual-proposed.png)

**Manual: proposed with a Market warning.** Earlier the same day ETH had moved 7.06%, so the Market agent said no.
Risk and Cost approved, and the user must acknowledge the warning before signing.

![Manual analysis ending in PROPOSED with a Market warning](docs/screenshots/manual-proposed-market-warning.png)

**Manual: no trade.** Same market, medium risk profile. The 24-hour range was above the profile limit, so
the Risk agent vetoed the trade. The rule check lists what passed and what blocked.

![Manual analysis ending in NO TRADE](docs/screenshots/manual-no-trade.png)

**Autonomous: on-chain policy for an ENS-verified agent**

![Autonomous policy with a verified ENS agent](docs/screenshots/autonomous-policy-ens.png)

**Test my guardrails.** The page simulates rule-breaking trades against the user's own TradeVault policy.
The daily-limit case is skipped when it cannot be tested without also breaking the per-trade limit.

<img src="docs/screenshots/guardrail-test.png" alt="Guardrail test: four blocked, one skipped, one allowed" width="460" />

**Activity log.** Two rounds the agent refused, and one swap that TradeVault executed.

![Autonomous activity log with refused rounds and a confirmed swap](docs/screenshots/activity-log.png)

## How it works

1. The user sets a USDC amount, maximum buy price, risk profile, and slippage limit. The interface shows the CoinGecko market price separately from the Sepolia pool quote.
2. The decision engine requires Risk and Cost approval. In manual mode, a Market `NO` or `ABSTAIN` requires explicit acknowledgment. Missing, stale, or invalid data prevents a proposal.
3. In manual mode, the user reviews the exact quote and minimum output, approves USDC as needed, and signs the swap. TradeVault enforces the minimum output and deadline.
4. Autonomous mode uses a separate onchain policy with an authorized agent, expiry, per-trade and daily spending limits, and price and slippage caps. It also requires a Market `YES` vote. The user can revoke the policy to remove future agent authority. This mode requires a deployment that supports agent policies.
5. On `/autonomous`, **Test my guardrails** simulates trades that break each policy limit, plus one trade inside the limits, against TradeVault with `eth_call`. It shows the contract's real answer (for example `PolicyLimitExceeded`), and nothing is sent, signed or spent.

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
- `RUNNER_AGENT_ENS` — optional Sepolia ENS name of the agent wallet. When set, the runner stops unless the
  name resolves to the signing wallet. After a confirmed trade it attempts to publish a status record, when
  the name's owner has delegated that record to the agent.

```bash
yarn runner
yarn runner --once
```

The first command polls until the trade cap is reached or you stop it. The second runs one round,
which can submit a trade if the policy and agent votes allow it. The agent wallet holds test ETH for
gas only. USDC comes from the user and WETH goes directly to them. TradeVault enforces the policy
limits onchain.

## Run the agent in your browser

On /autonomous, connect a Sepolia test wallet, create a browser agent, and fund it with test ETH for gas.
Authorize the agent address in the policy form, then start it and keep the tab open.
Its signing key and activity stay in this browser. The app server provides analysis and TradeVault enforces the policy onchain.
The browser card can return the remaining gas funds and delete the key.

## Architecture

- The Next.js interface collects trade conditions and shows analysis and transaction results.
- The TypeScript analysis layer combines the agent votes with deterministic decision rules.
- The Foundry contracts enforce price, slippage, and deadline constraints.

- [docs/SCOPE.md](docs/SCOPE.md) — product scope and rules
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — architecture
- [FEEDBACK.md](FEEDBACK.md) — Uniswap developer feedback
- [docs/planning/](docs/planning/) — task plan, day plan and AI prompts

## How we worked (and where we used AI)

AgentTrust was designed, decided and verified by our team; AI coding assistants helped us implement it.

- **We wrote the specs first.** Product rules ([SCOPE](docs/SCOPE.md)), architecture, types, contract
  interface and price math ([ARCHITECTURE](docs/ARCHITECTURE.md)), and a task plan
  ([TASKS](docs/planning/TASKS.md)) that gave each task an owner, the files it may touch and the test it needs.
- **We made the decisions:** network, pool and fee tier (from our own read-only checks of Uniswap pools),
  agent voting rules and thresholds, risk limits, the on-chain policy model and the security rules
  (agent wallet never holds tokens, test wallets only, no keys in the repo).
- **AI assistants implemented each task** from our prompt and spec. Our task prompts are published in
  [docs/planning/prompts/](docs/planning/prompts/) and added there as each task is reported; the rules the assistants had to follow are in
  [CLAUDE.md](CLAUDE.md) and [AGENTS.md](AGENTS.md).
- **We reviewed and tested the changes.** Most pull requests were reviewed by another team member, who
  ran the relevant tests (unit, Foundry, Sepolia fork) and sometimes a local end-to-end run. AI assistants
  supported some of these reviews; team members made the approve and merge decisions.
- **We did the on-chain setup ourselves:** faucets, deploys, approvals, policy setup and the manual Sepolia
  swaps, signed in our own wallets. The autonomous trade was signed by the runner's agent wallet, within
  the limits we set on-chain. The demo video is narrated by a team member in their own voice (no AI voice).

| Part | Main files | AI assistance | Team |
|---|---|---|---|
| Contracts | `packages/foundry/contracts/`, `packages/foundry/test/` | Wrote code and tests from our interface | Designed the interface and checks, ran fork tests, deployed and verified on Sepolia |
| Agents and decision engine | `packages/nextjs/lib/agents/`, `lib/decision/`, `lib/pricing/` | Wrote code and tests | Set the voting rules, thresholds and price math |
| Uniswap quote and market data | `lib/uniswap/`, `lib/market-data/`, `app/api/` | Wrote code and tests | Chose the route and fee tier, checked quotes against real swaps |
| Interface | `packages/nextjs/app/`, `components/agenttrust/` | Wrote components | Designed the flows, tested them with real wallets |
| Autonomous runner | `lib/autonomous/`, `scripts/autonomous-runner.ts` | Wrote code and tests | Set the limits and ran the first autonomous trade on Sepolia |
| Docs and scripts | README, `docs/`, `docs/scripts/`, `FEEDBACK.md` | Drafted most of the text from our notes and results | Decided the content, checked the numbers and links |

AI tools per member: Emircan Aydemir and Enes Çeçen used Claude Code, Cuma Aksoy used Google Antigravity
CLI (Gemini), Yılmaz Doğan used Codex (ChatGPT) and ImageGen (unused logo drafts before kickoff and a
cover image draft after it).
The shipped logo (`public/agenttrust.svg`) and favicon were drawn with Codex.

## Before the hackathon

Before kickoff (Dec 3, 20:00 TRT) we only wrote planning documents (SCOPE, ARCHITECTURE, TASKS,
[DAY_PLAN](docs/planning/DAY_PLAN.md); the architecture doc includes draft types and the contract
interface), set up our dev tools and did read-only testnet research.
No project code existed before kickoff. The first commit is the unmodified Scaffold-ETH 2 template
(Dec 3, 20:04 TRT); everything after it was written during the event.

## Deployed contracts

`yarn deploy` deploys the local TradeVault, mock USDC, mock WETH, and mock router to Anvil.

**Ethereum Sepolia** (Uniswap v3 route: USDC → WETH, fee 500, SwapRouter02):

| | |
|---|---|
| TradeVault (current: manual + autonomous mode, verified source) | [`0x2EC3A3051b8B9aC488d145a0B8c8Da100318Ec97`](https://sepolia.etherscan.io/address/0x2EC3A3051b8B9aC488d145a0B8c8Da100318Ec97#code) ([deploy tx](https://sepolia.etherscan.io/tx/0xfbc1758473b2d236c8b60996e74dfa35bad897ad026c2b2206968282c432cdca)) |
| TradeVault (first version: manual mode only, verified source) | [`0xe33684C72188C0FFBc200E8a26e1bd9Fee2c69A1`](https://sepolia.etherscan.io/address/0xe33684C72188C0FFBc200E8a26e1bd9Fee2c69A1#code) |
| Deploy script | [`packages/foundry/script/DeployTradeVault.s.sol`](packages/foundry/script/DeployTradeVault.s.sol) |
| Sample swap through the first TradeVault | [`executeBuy` tx](https://sepolia.etherscan.io/tx/0xab3a1f7ca7faa30a4b0bf98f1c1307c98526a0877509a47f4c504eb091bc4d1a): 5 USDC → 0.000105629376618897 WETH; on-chain minimum 0.000104573082852709 WETH (quote − 1%) |
| Sample autonomous trade (current TradeVault) | [`executeBuyFor` tx](https://sepolia.etherscan.io/tx/0xd8a7dfa541943db0c64eaf1a933d1eb0a71c928c8cf8f3a97e43916a49b84e9e), block 12271002. The [agent](https://sepolia.etherscan.io/address/0x58aAb78686218ab0Df43DC5D9F6eF9428d2822D5) submitted the trade. 5 USDC bought 0.000106246254168039 WETH (106246254168039 wei), sent directly to the [user](https://sepolia.etherscan.io/address/0x1CBA7da7EF26fA520D78f769241A884D9a90666a). |

For the autonomous sample, Market, Risk and Cost all voted YES (PROPOSED). The policy allowed 5 USDC per trade and 10 USDC per day, with a 49,500 USDC/ETH cap (about 5% above the fresh Sepolia quote of 47,076) and 1% slippage. After the trade, `spentToday` was 5 USDC. The agent and TradeVault each held 0 USDC and 0 WETH.

The Sepolia test pool prices ETH at about 47,000 USDC. That is a testnet value, not the market price.
For the sample swap the max price was set 2% above the fresh quote, and TradeVault checked the price floor, slippage, deadline and request ID on-chain.

## Uniswap integration

The testnet route is Ethereum Sepolia, Uniswap v3, USDC/WETH, fee tier 500 (0.05%).
QuoterV2 returns the quote using `quoteExactInputSingle` and SwapRouter02 executes the swap using
`exactInputSingle`. For verified contract addresses, see [Uniswap notes](docs/UNISWAP_NOTES.md).

Example direct swap of 5 USDC for 105629651493323 wei WETH on Sepolia:
[USDC approval](https://sepolia.etherscan.io/tx/0xba6a68cc9ef353adff4231c4326d9c910f1be142068723ad7a5ff213f8e4c65f) and
[swap](https://sepolia.etherscan.io/tx/0xde94e5dd6e22f0bb55ddf42449d6465e2b9767465834ed5e3e4ae818ac3b702d).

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
- [`twap.ts` L187–L210](https://github.com/emircanaydemir-commits/agenttrust/blob/ad1618a4f2c4a3c14522dd749324423f03647f11/packages/nextjs/lib/uniswap/twap.ts#L187-L210) and [`cost.ts` L84–L130](https://github.com/emircanaydemir-commits/agenttrust/blob/ad1618a4f2c4a3c14522dd749324423f03647f11/packages/nextjs/lib/agents/cost.ts#L84-L130):
  the average-price guard. The Cost agent reads the 30-minute average of the same pool from its on-chain
  oracle (`IUniswapV3Pool.observe`, pool found with `factory.getPool`) and votes NO when the QuoterV2 quote
  is more than 2% above it, or when the average cannot be read. This catches a pool price that was pushed
  up for a moment, even if it is still under the user's price limit.

## ENS agent identity

Users should not have to trust a raw `0x…` agent address. The autonomous agent has an **ENSv2 name on
Ethereum Sepolia**: [`agent.agenttrust-demo.eth`](https://sepolia.app.ens.domains/agent.agenttrust-demo.eth)
([ENS Explorer](https://sepolia.explorer.ens.domains/agent.agenttrust-demo.eth)), a subname of
[`agenttrust-demo.eth`](https://sepolia.app.ens.domains/agenttrust-demo.eth). It resolves to the
[agent wallet](https://sepolia.etherscan.io/address/0x58aAb78686218ab0Df43DC5D9F6eF9428d2822D5).
No ENS name is hardcoded: it comes from `RUNNER_AGENT_ENS` or from what the user types.

What the name is used for:

- **Setting a policy.** The user can type an ENS name instead of an address in
  [`PolicyForm.tsx`](packages/nextjs/components/agenttrust/autonomous/PolicyForm.tsx). It is resolved to an
  address before the user signs `setAgentPolicy`.
- **Checking the agent.** [`RunnerStatus.tsx`](packages/nextjs/components/agenttrust/autonomous/RunnerStatus.tsx)
  and [`agent-identity.ts`](packages/nextjs/lib/ens/agent-identity.ts) verify the active policy agent. When a name is known
  (typed by the user or set in `RUNNER_AGENT_ENS`), it is resolved forward and compared with the on-chain
  agent address. Reverse lookup is used only when no name is given.
- **Agent profile.** [`AgentIdentityCard.tsx`](packages/nextjs/components/agenttrust/autonomous/AgentIdentityCard.tsx)
  shows the ENSIP-26 text records. On the demo name, `agent-context` describes the agent and
  `agent-endpoint[web]` points to <https://agenttrust-psi.vercel.app/autonomous>.
- **Runner check.** When it starts, [`autonomous-runner.ts`](packages/nextjs/scripts/autonomous-runner.ts)
  checks the name with [`runner-ens.ts`](packages/nextjs/lib/autonomous/runner-ens.ts) and stops if it does
  not resolve to the signing wallet.
- **Trade status.** After a confirmed swap, [`status-publisher.ts`](packages/nextjs/lib/ens/status-publisher.ts)
  attempts to write a trade summary to the `agenttrust.status` text record with ENSv2
  `PermissionedResolver.setText`. It tries only when the agent holds the delegated role, and a failed write
  does not change the trade result. The interface cross-checks the record against the on-chain
  `TradeVault.SwapExecuted` logs.

The agent may write only that one record. The name's owner delegated the `agenttrust.status` key to the agent
wallet with `grantSetterRoles`
([grant tx](https://sepolia.etherscan.io/tx/0x0362e61665140c84d950b3e7a9be015b6df53e9ab52d5c6c3d5c062114e3e316),
block 12276707); the agent has no root role on the resolver.
[`ens-grant-status-role.ts`](packages/nextjs/scripts/ens-grant-status-role.ts) prepares and simulates that
grant without sending anything.

Status on Dec 6: the name, both profile records and the grant are on Sepolia, and the agent has written its
status end to end. A local runner started with `RUNNER_AGENT_ENS` set and the High risk profile passed the
name check, bought WETH for 1 test USDC
([swap tx](https://sepolia.etherscan.io/tx/0x18aae94e4c80611a93900540926e6be19f652ce5fa195aa8f159c7af3b067d27),
block 12279234) and then wrote `agenttrust.status` from the agent wallet
([setText tx](https://sepolia.etherscan.io/tx/0x2e3cc5cc7e9c3537b88f842da5d90de068efbcfd11c5974b92d57a7b566d1bc2),
block 12279235). The record's `lastTx` is that swap. We have seen this once.

![Agent identity card on the live site, showing the last trade the agent reported in its ENS record](docs/screenshots/ens-agent-status.png)

Taken from the live site on Dec 6, without a wallet connected. Check it yourself:

- **The record:** open [`agent.agenttrust-demo.eth` on the Sepolia ENS app](https://sepolia.app.ens.domains/agent.agenttrust-demo.eth)
  and read the `agenttrust.status` text record.
- **Who wrote it:** the [setText tx](https://sepolia.etherscan.io/tx/0x2e3cc5cc7e9c3537b88f842da5d90de068efbcfd11c5974b92d57a7b566d1bc2)
  is sent by the agent wallet `0x58aAb78686218ab0Df43DC5D9F6eF9428d2822D5`, not by the name's owner.
- **What it points to:** the record's `lastTx` is the
  [swap tx](https://sepolia.etherscan.io/tx/0x18aae94e4c80611a93900540926e6be19f652ce5fa195aa8f159c7af3b067d27),
  a `TradeVault.executeBuyFor` call from the same wallet.
- **In the app:** the card above is on <https://agenttrust-psi.vercel.app/autonomous>.

## Known limitations

Found in our own security review on Dec 5. The deployed TradeVault on Sepolia stays as it is for the
hackathon; the fixes for 1 and 2 need a contract change.

**1. Slippage is checked against the agent's own quote.**

- What it limits: TradeVault enforces the per-trade limit, the daily limit and the max price on-chain, for
  every agent trade. The agent can never buy above your max price, and the WETH always goes to your wallet.
- What it does not limit: the slippage limit is applied to the `quoteOut` value the agent submits, not to a
  price the contract reads itself. A compromised agent key could submit a low quote and make a trade fill
  at a worse price than your slippage setting suggests, up to your max price. Keep the max price close to
  the market price.
- Planned fix: derive the minimum output on-chain from the Uniswap pool's TWAP instead of the agent's quote.

**2. The agent budget is the USDC allowance, shared with Manual trades.**

- What it limits: the agent can spend at most the USDC allowance you gave TradeVault, and every agent
  trade still has to stay inside the per-trade and daily limits, the max price and the expiry.
- What it does not limit: TradeVault has no separate autonomous budget. Manual trades use the same allowance,
  and ERC-20 `approve` replaces the allowance instead of adding to it. A Manual approval you do not complete
  raises what the agent may spend; a completed Manual trade uses part of the agent budget. The Manual page
  warns about this before you approve or sign when you have an active agent policy
  ([`manual-approval.ts`](packages/nextjs/lib/manual-approval.ts)).
- Planned fix: a separate autonomous budget counter in TradeVault, so Manual approvals no longer change it.

**3. The browser agent's key is stored in plain text, and there is no full Content-Security-Policy.**

- What it limits: every page is sent with `X-Frame-Options: DENY` and `frame-ancestors 'none'` (it cannot be
  framed), `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`
  ([`security-headers.ts`](packages/nextjs/lib/security-headers.ts)). The browser agent's key never leaves the
  browser, and the agent can only trade inside your on-chain policy.
- What it does not limit: the key sits in `localStorage` as plain text, and there is no full CSP (`script-src`,
  `connect-src`), because it could break the wallet SDKs, RPC and market data calls. Any script that runs on
  the page could read the key. **Testnet only: do not use the browser agent on mainnet.**
- Planned fix: a full CSP tested against every wallet, and a key that is encrypted or kept in a wallet.

## Team
Emircan Aydemir · Enes Çeçen · Cuma Aksoy · Yılmaz Doğan
