# AgentTrust — Demo Script & Verification Evidence

## Scene 1 — Successful Swap
_To be filled in T23._

## Scene 2 — Cost Veto (No Transaction Sent)
_To be filled in T23._

## Scene 3 — On-Chain Contract Protection (Foundry Test)

> **Label for video:** Executed as a deterministic Foundry unit test against `MockSwapRouter` (since mainnet/testnet pool slippage cannot be artificially forced down by exactly 1 wei on demand).

### What this proves
- `TradeVault` computes `effectiveMinOut = max(priceFloorMinOut, userApprovedMinOut)` on-chain (`31680000000000000` wei for 100 USDC, 0.032 WETH quote, 1% slippage, 3,200 USDC/ETH max price).
- When the router delivers **exact** `effectiveMinOut` (`31680000000000000` wei), `executeBuy` succeeds.
- When the router delivers **1 wei less** (`31679999999999999` wei), `TradeVault` reverts atomically with `InsufficientOutput(31679999999999999, 31680000000000000)` and leaves the user's USDC balance and `executed` flag untouched.

### Command for video
```bash
cd packages/foundry && forge test -vv --match-test test_Demo
```

### Observed output
```text
No files changed, compilation skipped

Ran 2 tests for test/TradeVault.t.sol:TradeVaultTest
[PASS] test_Demo_AcceptsExactEffectiveMin() (gas: 247217)
Logs:
  Demo Scene 3 - priceFloor (wei): 31250000000000000
  Demo Scene 3 - userApproved (wei): 31680000000000000
  Demo Scene 3 - effectiveMinOut (wei): 31680000000000000
  Demo Scene 3 - received == effectiveMinOut -> PASS: 31680000000000000

[PASS] test_Demo_RevertWhen_OutputOneWeiBelowMin() (gas: 285015)
Logs:
  Demo Scene 3 - required effectiveMinOut (wei): 31680000000000000
  Demo Scene 3 - router output (1 wei below): 31679999999999999
  Demo Scene 3 - TradeVault reverted with InsufficientOutput

Suite result: ok. 2 passed; 0 failed; 0 skipped (2 total tests)

Ran 1 test suite in 4.49ms (1.27ms CPU time): 2 tests passed, 0 failed, 0 skipped (2 total tests)
```

### Gas Report (`forge test --gas-report`)
Measured across 21 passing tests (`TradeVaultTest` 17 + `PriceMathTest` 4) with `MockSwapRouter`:

| Metric | Value |
|---|---|
| `TradeVault` deployment cost | `1,023,905` gas (`5,059` bytes) |
| `executeBuy` min (early revert) | `30,091` gas |
| `executeBuy` avg | `139,460` gas |
| `executeBuy` median | `207,341` gas |
| `executeBuy` max (full swap) | `210,134` gas |
| `previewMinOut` median | `1,959` gas |
