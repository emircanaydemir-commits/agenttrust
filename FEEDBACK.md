# Uniswap Developer Feedback

Notes on issues, missing docs and suggestions we hit while building AgentTrust with Uniswap.
Add entries as they happen (date, what we tried, what went wrong, what would have helped).

## Entries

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

