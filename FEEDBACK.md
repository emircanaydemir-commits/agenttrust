# Uniswap Developer Feedback

Notes on issues, missing docs and suggestions we hit while building AgentTrust with Uniswap.
Add entries as they happen (date, what we tried, what went wrong, what would have helped).

## Entries

### 2026-12-05 — Reading the pool's own TWAP from an app was easy, but needed two things we worked out ourselves (T45)
- **What we tried:** A price guard for our Cost agent: compare the QuoterV2 quote with the 30-minute average of the same USDC/WETH pool, read with `IUniswapV3Pool.observe([1800, 0])` from a viem server adapter.
- **What went wrong:**
  - Turning the average tick into a human price off-chain took care: token order decides the direction (USDC is `token0` in our pool, so a higher tick means a cheaper ETH), and the two tokens have different decimals. We wrote and tested this conversion ourselves.
  - We could not tell in advance whether a testnet pool keeps enough history. `observe` reverts with `OLD` when the window is longer than the stored observations, so we first had to read `slot0().observationCardinality` (900 on our pool) and try several windows by hand.
- **What would have helped:** A short TypeScript/viem example for "pool TWAP as a price" that handles token order and decimals, and a note on how to check `observationCardinality` (and raise it with `increaseObservationCardinalityNext`) before relying on a window.
- **What worked well:** No extra contract or oracle was needed. The same pool we quote and swap on gave us a manipulation-resistant reference price with two read calls (`factory.getPool`, `observe`).

### 2026-12-03 — The deployments feed has no testnet token addresses (T04)
- **What we tried:** Finding QuoterV2, SwapRouter02, WETH and USDC for Sepolia, Base Sepolia and Unichain Sepolia using `developers.uniswap.org/deployments.json`.
- **What went wrong:** The feed lists the protocol contracts but no WETH or USDC for testnets. WETH is only in the "Wrapped Native Token Addresses" table on each chain page. USDC is not on any Uniswap page, so we had to use Circle's docs. We then had to check, with `factory.getPool` and `liquidity()`, that the Circle USDC is the token the pools actually use.
- **What would have helped:** WETH and the canonical test USDC as records in `deployments.json`, ideally with the deepest USDC/WETH pool and its fee tier for each testnet.

### 2026-12-03 — The feed and the Unichain Sepolia page give different addresses (T04)
- **What we tried:** Cross-checking addresses between `deployments.json` and the Unichain deployments page.
- **What went wrong:** For Unichain Sepolia, `TickLens` and `UniswapInterfaceMulticall` have different addresses in the feed and on the page. Factory, QuoterV2 and SwapRouter02 match. We don't use the two that differ, but the mismatch makes it hard to trust either source.
- **What would have helped:** One generated source of truth, or a note saying which source wins.

### 2026-12-03 — QuoterV2 and SwapRouter02 order their params differently (T04)
- **What we tried:** Building the `cast call` / `cast send` tuples for `quoteExactInputSingle` and `exactInputSingle`.
- **What went wrong:** Nothing failed, but it is an easy trap. QuoterV2 orders its params as `(tokenIn, tokenOut, amountIn, fee, sqrtPriceLimitX96)`. SwapRouter02 orders them as `(tokenIn, tokenOut, fee, recipient, amountIn, amountOutMinimum, sqrtPriceLimitX96)`. SwapRouter02 also has no `deadline`, unlike the original SwapRouter, and most older tutorials still show the 8-field struct.
- **What would have helped:** A side-by-side "quote, then swap the same route" example in the v3 docs using SwapRouter02, with a cast or viem snippet.

### 2026-12-03 — Testnet prices differ a lot between chains (T04)
- **What we tried:** Comparing quotes for 1 USDC → WETH on three testnets.
- **What went wrong:** We got ≈2.1e13 wei on Sepolia, ≈2.7e14 wei on Base Sepolia and ≈3.3e13 wei on Unichain Sepolia. A hard-coded or price-feed-based `amountOutMinimum` would revert or be meaningless.
- **What would have helped:** A short docs note that testnet pool prices are arbitrary, so `minOut` must always come from a fresh QuoterV2 call.

### 2026-12-03 — The testnet pool price is far from the market price, which breaks price-limit logic (T04)
- **What we tried:** Quoting 5 USDC → WETH on every fee tier of the Sepolia, Base Sepolia and Unichain Sepolia USDC/WETH pools.
- **What went wrong:** Sepolia gives ≈47,000 USDC/ETH on every tier and Unichain Sepolia ≈30,000. Base Sepolia is the closest, at ≈3,600 USDC/ETH on fee 3000, but its pools are much shallower. Our product checks the quote against a user's realistic max price (e.g. 3,200 USDC/ETH). With the deepest pool (Sepolia, fee 500) every analysis ends in a cost veto, because `amountIn / maxPrice` is far above the testnet quote. An honest demo has to label the testnet pool price separately from the market price.
- **What would have helped:** One "reference" USDC/WETH testnet pool kept near the market price, or a docs note listing which testnet pools are realistic for price-sensitive demos.

### 2026-12-04 — Reads right after a swap receipt can be one block stale on public RPCs (T04)
- **What we tried:** Our scripted direct swap: `approve` USDC to SwapRouter02, wait for the receipt, read `allowance()`, then call `exactInputSingle`.
- **What went wrong:** On a public Sepolia RPC the node behind the load balancer was sometimes one block behind the receipt. `allowance()` read 0 right after a successful approve, so the dry run reverted with `STF` and the script stopped. Balance-before/after checks around the swap had the same race.
- **What would have helped:** A short note in the swap guides: after a write, read state at the receipt's `blockNumber` (or retry until the node has caught up) before quoting or swapping again. Fix on our side: retry the read, and skip `approve` when the allowance is already enough.

### 2026-12-04 — SwapRouter02 reverts with short strings, not custom errors (T04, T13, T15)
- **What we tried:** Showing users a clear reason when a swap fails, both from a direct `exactInputSingle` and through our vault contract.
- **What went wrong:**
  - SwapRouter02 reverts with legacy strings (`"Too little received"`, `"STF"`) instead of typed custom errors, so a UI has to string-match them.
  - Because the router enforces `amountOutMinimum` itself, our vault's own typed `InsufficientOutput(received, required)` error never fires on a real router. The user only sees "Too little received", with no numbers.
  - In a dry run, `"STF"` is ambiguous: missing allowance, missing balance and a stale read all look the same.
- **What would have helped:** A table in the v3 periphery docs listing every revert string with its cause and fix (`STF` = transferFrom failed: check allowance/balance; `Too little received` = `amountOutMinimum` not met: re-quote).

### 2026-12-04 — QuoterV2 looks like a write function in the ABI (T04, T11)
- **What we tried:** Calling `quoteExactInputSingle` from scripts and from a viem server adapter.
- **What went wrong:** QuoterV2 functions are not `view`: they simulate the swap and return the result through a revert. Tools treat them as state-changing. With `cast call` it is fine, but in viem you need `simulateContract` (or a raw `eth_call`): `readContract` only accepts `view`/`pure` functions in its types. This surprised us the first time.
- **What would have helped:** A one-line warning at the top of the QuoterV2 reference ("call it with eth_call / simulateContract, never send a transaction"), plus a viem snippet.

### 2026-12-04 — The docs push Universal Router, but SwapRouter02 is the simpler fit for a contract integration (T04, T08)
- **What we tried:** Choosing a router for a vault contract that does one fixed USDC → WETH single-hop swap.
- **What went wrong:** The v3 deployments page says Universal Router is the preferred entrypoint and replaces SwapRouter02. For a contract integration, Universal Router means command encoding plus Permit2 approvals. SwapRouter02's `exactInputSingle` is one typed call with a plain ERC-20 approve. It was not clear whether SwapRouter02 is still supported on testnets, or whether new integrations should avoid it.
- **What would have helped:** A short "which router should I use?" section: SwapRouter02 for simple on-chain integrations, Universal Router for apps that need multi-protocol routing and Permit2, and a support/deprecation status for each on every chain.

### 2026-12-04 — What worked well (T04, T13)
- **`deployments.json`** was the most useful resource. One machine-readable file, with chain, contract, address and status for every chain, let us script the address lookup and verify every contract on-chain in minutes. Linking to its source repo (`github.com/Uniswap/contracts`) also helped when the docs site was slow or unreachable from our network.
- **QuoterV2 and SwapRouter02 agree exactly when they use the same route.** Our live swap of 5 USDC received exactly the QuoterV2 amount (105629651493323 wei WETH), and our Sepolia fork test reproduced it at a pinned block. That made it easy to compute `minOut` as `quote × (1 − slippage)` with confidence.
- **The tooling is simple to script.** `factory.getPool` + `liquidity()` + one QuoterV2 call per fee tier was enough to compare testnets and pick the deepest pool without any SDK.

