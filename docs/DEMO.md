# AgentTrust — Demo Script & Verification Evidence

## Video script

Target runtime: **3:30**. Capture the desktop at 720p or higher and record one team member speaking in English. Trim idle waits at normal playback speed. Keep any slide to four bullets or fewer. [ETHGlobal video guidelines](https://ethglobal.com/events/agenticmarkets/info/details)

| Time | Show on screen | English narration |
| --- | --- | --- |
| 0:00–0:20 | AgentTrust title and the trade form | An AI trading agent can explain a trade in seconds. The hard part is knowing which rule it followed and whether it can exceed your limits. AgentTrust shows the decision and lets TradeVault enforce the limits onchain. |
| 0:20–0:40 | Enter the trade conditions, select High for the demo, then click Analyze | We enter five test USDC, a maximum buy price and a slippage limit. We select High for this demo because live volatility can trigger a Risk veto on Medium. Market, Risk and Cost each show their vote and the rule behind it. |
| 0:40–0:58 | Highlight the separately labeled CoinGecko price and Uniswap quote | This is the CoinGecko market price. The quote beside it comes from the Sepolia Uniswap pool. Around forty-seven thousand USDC per ETH here is a testnet pool price. We set our demo limit relative to the fresh pool quote. |
| 0:58–1:20 | Scene 2. Set the cap below the quote and reanalyze. Show Cost NO and NO_TRADE | We lower the price cap below the quoted buy price. Cost vetoes the swap and the app reports No Trade. Even if Market and Risk agree, Cost can stop the proposal. No transaction is sent. |
| 1:20–1:40 | Scene 1. Set a cap above the fresh quote. Reanalyze and open the approval summary | For the demo, we set the cap about five percent above the fresh pool quote. Risk and Cost approve. The summary shows the exact input, price cap and minimum WETH. We acknowledge any Market warning before signing. |
| 1:40–2:04 | Approve USDC, then sign the swap. Cut receipt wait at normal speed | The wallet asks for USDC allowance first, then for the swap signature. Before sending the swap, AgentTrust compares the minimum with TradeVault and simulates the call. The contract applies the limits again during execution. |
| 2:04–2:18 | Confirmed receipt and its Sepolia Etherscan transaction | The receipt shows the WETH received. We open the matching Sepolia transaction to verify that it went through TradeVault and executed on Uniswap. |
| 2:18–2:43 | Scene 3. Show the Foundry output with the caption “Executed as a deterministic test” | This next result was executed as a deterministic test. The contract accepts exactly the required minimum. When the router delivers one wei less, TradeVault reverts with InsufficientOutput and the user's USDC balance stays unchanged. |
| 2:43–3:12 | Scene 4. Show Runner status below Onchain policy, run `yarn runner --once`, show the Activity log and its Sepolia Etherscan link, then revoke | The policy is active. This card shows today's spend and remaining budget. We run one round. All three agents must vote yes before a trade can go through. The activity log shows the result. Here's the transaction on Sepolia Etherscan. Revoke switches the policy back to inactive. |
| 3:12–3:30 | Return to the result. Highlight the quote, the user's limits and the chain receipt | AgentTrust makes the decision visible, then enforces the trade limits in TradeVault. Our integration uses Uniswap v3 QuoterV2 for quotes and SwapRouter02 to execute the same route. Everything shown here uses test funds. |

For Scene 4, use Cuma's verified recording or an end-to-end run on a T25-enabled deployment. Label local footage as local and show an explorer link only for a real Sepolia transaction. If the activity log is labeled “Simulated log”, identify it as sample data. If the only available footage is simulated or the run cannot be verified, omit the segment and use the remaining **3:01** cut. Keep the wallet approval and the swap signature visible even when receipt waits are trimmed.

## Recording checklist

### Before hitting record
- **Wallet:** Dedicated **test account only** in MetaMask (never a mainnet/personal wallet).
- **Network & config:** MetaMask and app on **Ethereum Sepolia** (`chainId 11155111`, `NEXT_PUBLIC_CHAIN_ID=11155111`, `USE_MOCKS=false`).
- **Balances:** Test ETH for gas in the user wallet (and agent test wallet if recording Scene 4) plus ≥10 test Sepolia USDC.
- **Display & audio:** Browser / capture area at **1280×720 or higher**, single speaker in English, normal playback speed.
- **Clean screen:** Turn on Do Not Disturb (all OS/browser notifications off), close unrelated tabs and bookmarks.
- **No secrets visible:** Close all `.env` files and clear terminal scrollback so `RPC_URL`, API keys, seed phrases, and private keys **never** appear on screen.

### Video rules & export check
- **Final duration:** Exported video must be **2:00–4:00** (target **3:30**; **3:01** fallback without Scene 4).
- **Resolution & capture:** Desktop screen recording at **720p or higher** (`1280×720+`) — **no phone camera recording**.
- **Speed:** **Normal playback speed (1×)** throughout — trim idle waits cleanly without speeding up.
- **Audio:** **One team member's own voice** in English — **no AI or TTS narration**.
- **Export verification:** Confirm the final exported file meets all rules above ([ETHGlobal video guidelines](https://ethglobal.com/events/agenticmarkets/info/details)).

### Scene order & starting states
1. **Intro & live price comparison (`0:00–0:58`):** Open `/` on Sepolia with the trade form visible; enter `5` USDC and `High` risk profile.
2. **Scene 2 — Cost veto (`0:58–1:20`):** Set max price below the fresh Sepolia pool quote (e.g. `45,000` when quote is ~`47,000`) → `NO_TRADE` (`COST_VETO`), no wallet prompt.
3. **Scene 1 — Successful swap (`1:20–2:18`):** Start with `0` USDC allowance to `TradeVault`; raise max price to about 5% above the fresh quote → `PROPOSED` → approve exact `5` USDC → sign `executeBuy` → confirmed receipt + Sepolia Etherscan tx.
4. **Scene 3 — Contract protection (`2:18–2:43`):** Clean terminal in `packages/foundry` ready for `forge test -vv --match-test test_Demo` (caption: *"Executed as a deterministic test"*).
5. **Scene 4 — Autonomous mode (`2:43–3:12`, optional):** Start on `/autonomous` with **no active policy** (`Inactive`) → approve USDC + `setAgentPolicy` (`Active`) → run `yarn runner --once` from the repo root → show the executed round below Revoke and open its Sepolia Etherscan link → click **Revoke** (`Inactive`). *(Label local footage as local; if omitted, use the 3:01 cut.)*

## Scene 1 — Successful Swap

- On Sepolia, enter 5 test USDC and use the **High** risk profile for the recorded demo. Set the maximum price about 5% above the current Sepolia pool quote and use 1% slippage. Say both the approximate pool price (around 47,000 USDC/ETH if the fresh quote is near that level) and the cap adjustment in the video. Reanalyze and continue only if the live result is `PROPOSED`.
- Review the approval summary and acknowledge any Market warning. Show the two wallet actions in order, USDC allowance and swap signature. On confirmation, open the Etherscan link for the transaction shown in the receipt.
- Existing reference for the same flow: [verified TradeVault swap](https://sepolia.etherscan.io/tx/0xab3a1f7ca7faa30a4b0bf98f1c1307c98526a0877509a47f4c504eb091bc4d1a). It used 5 test USDC and received 0.000105629376618897 WETH. If using this transaction in the video, label it as a prior run.

## Scene 2 — Cost Veto (No Transaction Sent)

- With the same amount, set the maximum price below the fresh Sepolia pool quote. For example, use 45,000 USDC/ETH if the quote is near 47,000. Click **Analyze**.
- Show the quote and cap, the Cost agent's `NO` vote, and `NO_TRADE` with `COST_VETO`. Keep the camera on the result long enough to see that the flow stops before wallet approval.
- If live data also yields a Risk veto, show both reasons or record again when Risk passes. The veto scene sends no transaction.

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

## Scene 4: Autonomous mode

_For the live cut, use a T25-enabled Sepolia deployment with live data (`USE_MOCKS=false`). Run the app and the local runner against the same configuration so the page reads the recorded round._

1. **Policy setup:** On `/autonomous`, the user sets the agent wallet address, per-trade limit, daily UTC limit, max USDC/ETH price, max slippage % (stored on-chain in BPS), and expiry (`validUntil`), then signs two transactions: `USDC.approve(TradeVault, budget)` and `TradeVault.setAgentPolicy(policy)`.
2. **Unanimous 3-agent gate:** From the repo root run `yarn runner --once` as documented in the README. The runner checks the on-chain policy and runs analysis in `autonomous` mode. A trade executes **only when Market, Risk, and Cost all vote `YES`** (unlike manual mode, a Market `NO`/`ABSTAIN` blocks with `MARKET_REQUIRED`). On `PROPOSED`, the agent simulates and submits `TradeVault.executeBuyFor(user, buyParams)`. USDC is pulled from the user and WETH goes directly to the user; the agent wallet never holds tokens.
3. **Status and activity:** Below **Onchain policy**, show **Active**, today's spend (UTC) and the remaining daily budget. Below **Revoke agent**, show the real runner round in **Activity log**. For an executed Sepolia trade, open **View transaction on Sepolia Etherscan**. A skipped round is evidence of a check. It has no executed trade to show.
4. **Contract rejection on limit breach:** Any call exceeding `maxAmountPerTrade`, the daily UTC `dailyLimit`, or passing looser price/slippage than the policy is rejected on-chain with `PolicyLimitExceeded` (covered in `TradeVaultAutonomous.t.sol` and the Sepolia fork test `TradeVaultFork.t.sol`).
5. **Immediate stop via revoke:** Clicking **Revoke** calls `TradeVault.revokeAgent()` (works even while paused), clearing the policy and emitting `AgentRevoked`. Show **Inactive**. Any further `executeBuyFor` call reverts with `NotAuthorizedAgent`.

> **Demo transparency note (`ARCHITECTURE.md` 10.5):** Live market conditions may not yield `PROPOSED` during recording. Say the fresh Sepolia pool price and any demo adjustments out loud. If the autonomous policy also uses a cap about 5% above the quote or a higher risk profile, say so before showing the runner round.
