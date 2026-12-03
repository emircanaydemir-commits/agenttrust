# CLAUDE.md — AgentTrust

Short rules for AI coding assistants. Scaffold-ETH 2 conventions: see @AGENTS.md.
Product rules: `docs/SCOPE.md`. Architecture, locked types, formulas: `docs/ARCHITECTURE.md`.

## What we build
USDC -> WETH buy assistant on a Uniswap testnet. Three deterministic agents (Market, Risk, Cost)
vote; a rule-based engine decides; the TradeVault contract enforces the user's limits on-chain.
The user always signs the swap in manual mode.

## Stack
- Monorepo: Scaffold-ETH 2 (Foundry). `packages/foundry` (Solidity ^0.8.24, OpenZeppelin v5),
  `packages/nextjs` (Next.js App Router, TypeScript, Tailwind/daisyUI, wagmi/viem, RainbowKit).
- Backend: Next.js API routes + zod. Tests: Foundry (`forge test`) and Vitest.
- Market data: CoinGecko `/coins/markets`. Quotes: Uniswap v3 QuoterV2. Swap: SwapRouter02
  `exactInputSingle`. Quote and swap always use the SAME route.

## Hard rules (never break)
1. The LLM never votes, vetoes or decides. `lib/decision/engine.ts` decides; LLM only explains.
2. PROPOSED requires Risk YES AND Cost YES. Market NO/ABSTAIN -> PROPOSED with a warning the
   user must confirm (manual). Autonomous mode also requires Market YES. "2/3 YES" is INVALID.
3. When in doubt -> NO_TRADE. Missing, stale or invalid data never becomes a trade proposal.
4. Token amounts and prices use `bigint` only. Solidity and TS formulas must match exactly
   (shared vectors: `packages/shared/vectors/price-math.json`).
5. TradeVault computes minOut itself (max of price floor and user-approved min), pulls funds
   only from msg.sender, sends WETH only to msg.sender, fixed pair/route, checks deadline,
   no external calldata to the router, atomic, replay-protected.
6. The approval summary shown to the user equals the signed parameters exactly.
7. Never invent contract or token addresses. Use only the official Uniswap deployment docs.
8. Never put private keys, seed phrases or API keys in code, commits or prompts.
   `.env*` files are gitignored (except `.env.example`). Secrets never use `NEXT_PUBLIC_`.
9. Mocks are for development only and are never presented as real swaps.

## Locked files (change only with team approval)
`packages/foundry/contracts/interfaces/ITradeVault.sol`, `packages/nextjs/lib/types.ts`.

## Workflow
- One task = one short-lived branch (`t07-price-math`), then a PR to `main`. `main` always works.
- Touch only the files listed for your task. Do not edit other people's files.
- Small, frequent commits: `type(scope): short message`, e.g. `feat(contract): add PriceMath`.
- Never rewrite history or commit dates (no amend/rebase/--date on pushed commits).
- A task is done only when its tests pass: `yarn foundry:test`, `yarn vitest`, or a screenshot.
- Write every Uniswap problem into `FEEDBACK.md` as it happens.

## Commands
`yarn chain` · `yarn deploy` · `yarn start` · `yarn foundry:test` · `yarn next:check-types`
