#!/bin/bash
# T13: USDC -> WETH swap THROUGH TradeVault.executeBuy on Ethereum Sepolia, signed in MetaMask (--browser).
# No private key / keystore is used. RPC key is redacted from all output.
#
# Usage:
#   ENV_FILE=/path/to/.env VAULT=0x... bash docs/scripts/t13-vault-swap.sh
#   The .env (never committed) needs: RPC_URL=<Ethereum Sepolia RPC>  ME=<signer wallet address>
#   When the script prints "APPROVE", open http://127.0.0.1:9545 (NOT localhost:9545), connect MetaMask with
#   the ME account on Sepolia, then confirm: approve 5 USDC to TradeVault (skipped if already set), then executeBuy.
# Demo rule (docs/UNISWAP_NOTES.md): the testnet pool price is ~47k USDC/ETH, so the max price is set from the
# fresh quote (+2%) and minOut = min(price floor, quote - 1% slippage), both enforced on-chain by TradeVault.
# Note: MetaMask may upgrade the account to a smart account (EIP-7702) and send executeBuy as a type-4 tx through
# its DelegationManager (redeemDelegations). The vault still sees the user as msg.sender (SwapExecuted.user = ME).
export PATH="$HOME/.foundry/bin:$PATH"
ENV_FILE="${ENV_FILE:-$HOME/agenttrust/.env}"
set -a; . "$ENV_FILE"; set +a
LOG="${LOG:-/tmp/t13-vault-swap.log}"; : > "$LOG"
redact() { sed -E 's#(/v2/|/v3/)[^/ "]+#\1***#g'; }
say() { echo "$*" | redact | tee -a "$LOG"; }

QUOTER=0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3
WETH=0xfff9976782d46cc05630d1f6ebab18b2324d6b14
USDC=0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238
FEE=500
AMOUNT_IN=5000000      # 5 USDC
SLIPPAGE_BPS=100       # 1%
SIGN="--browser --browser-disable-open --browser-port 9545"
TUPLE='(bytes32,uint256,uint256,uint256,uint16,uint256)'

# --- guards ---
[[ "$ME" =~ ^0x[0-9a-fA-F]{40}$ ]] || { say "ME gecersiz - DUR"; exit 1; }
[[ "$VAULT" =~ ^0x[0-9a-fA-F]{40}$ ]] || { say "VAULT gecersiz - DUR"; exit 1; }
[ "$(cast chain-id --rpc-url "$RPC_URL" 2>/dev/null)" = "11155111" ] || { say "SEPOLIA DEGIL - DUR"; exit 1; }
VUSDC=$(cast call $VAULT 'USDC()(address)' --rpc-url "$RPC_URL" 2>/dev/null)
[ "$(echo $VUSDC | tr A-F a-f)" = "$(echo $USDC | tr A-F a-f)" ] || { say "VAULT USDC farkli ($VUSDC) - DUR"; exit 1; }
[ "$(cast call $VAULT 'paused()(bool)' --rpc-url "$RPC_URL" 2>/dev/null)" = "false" ] || { say "VAULT paused - DUR"; exit 1; }

bal() { cast call $1 'balanceOf(address)(uint256)' $ME --rpc-url "$RPC_URL" 2>/dev/null | awk '{print $1}'; }
USDC0=$(bal $USDC); WETH0=$(bal $WETH)
say "=== hesap ${ME:0:6}...${ME: -4}  vault ${VAULT:0:6}...${VAULT: -4}"
say "=== ONCESI  USDC=$USDC0  WETH=$WETH0"
[ "${USDC0:-0}" -ge $AMOUNT_IN ] 2>/dev/null || { say "5 USDC yok - DUR"; exit 1; }

say "=== 1) TEKLIF"
QUOTE=$(cast call $QUOTER "quoteExactInputSingle((address,address,uint256,uint24,uint160))(uint256,uint160,uint32,uint256)" \
  "($USDC,$WETH,$AMOUNT_IN,$FEE,0)" --rpc-url "$RPC_URL" 2>&1 | head -1 | awk '{print $1}')
[[ "$QUOTE" =~ ^[0-9]+$ ]] && [ "$QUOTE" -gt 0 ] || { say "TEKLIF YOK - DUR"; exit 1; }
# 5e6 * 1e18 overflows bash 64-bit integers, so use bc for the price math.
PRICE_X6=$(echo "$AMOUNT_IN * 10^18 / $QUOTE" | bc)
MAX_X6=$(echo "$PRICE_X6 * 102 / 100" | bc)
[[ "$MAX_X6" =~ ^[0-9]+$ ]] && [ "$MAX_X6" -gt 0 ] || { say "fiyat hesabi gecersiz ($MAX_X6) - DUR"; exit 1; }
NOW=$(cast block latest -f timestamp --rpc-url "$RPC_URL")
DEADLINE=$(( NOW + 600 ))
REQ=$(cast keccak "agenttrust-t13-$ME-$NOW")
PARAMS="($REQ,$AMOUNT_IN,$MAX_X6,$QUOTE,$SLIPPAGE_BPS,$DEADLINE)"
say "quote=$QUOTE  quotedPriceX6=$PRICE_X6  maxUsdcPerEthX6=$MAX_X6  deadline=$DEADLINE"
say "requestId=$REQ"
PREVIEW=$(cast call $VAULT "previewMinOut($TUPLE)(uint256,uint256,uint256)" "$PARAMS" --rpc-url "$RPC_URL" 2>&1 | awk '{print $1}' | tr '\n' ' ')
say "previewMinOut (priceFloor userApproved effective): $PREVIEW"
[[ "$PREVIEW" =~ ^[0-9]+\ [0-9]+\ [0-9]+\ $ ]] || { say "previewMinOut okunamadi - DUR"; exit 1; }

say "=== 2) APPROVE 5 USDC -> TradeVault  (SIMDI http://127.0.0.1:9545 ac)"
alw() { cast call $USDC 'allowance(address,address)(uint256)' $ME $VAULT --rpc-url "$RPC_URL" 2>/dev/null | awk '{print $1}'; }
ALW=$(alw)
if [ "${ALW:-0}" -ge $AMOUNT_IN ] 2>/dev/null; then say "allowance zaten $ALW - approve atlandi"; else
  OUT=$(cast send $USDC "approve(address,uint256)" $VAULT $AMOUNT_IN $SIGN --rpc-url "$RPC_URL" 2>&1 | redact | tee -a "$LOG")
  echo "$OUT" | grep -q "1 (success)" || { say "APPROVE BASARISIZ/IPTAL - DUR"; exit 1; }
  say "APPROVE tx: https://sepolia.etherscan.io/tx/$(echo "$OUT" | awk '$1=="transactionHash"{print $2}')"
  # Public RPCs can lag a block behind the receipt, so retry the read.
  for i in 1 2 3 4 5 6; do ALW=$(alw); [ "${ALW:-0}" -ge $AMOUNT_IN ] 2>/dev/null && break; sleep 5; done
fi
[ "${ALW:-0}" -ge $AMOUNT_IN ] 2>/dev/null || { say "allowance yetersiz ($ALW) - DUR"; exit 1; }

say "=== 3) KURU DENEME executeBuy"
DRY=$(cast call $VAULT "executeBuy($TUPLE)(uint256)" "$PARAMS" --from $ME --rpc-url "$RPC_URL" 2>&1 | redact)
say "dry-run amountOut: $DRY"
echo "$DRY" | grep -qiE "error|revert" && { say "KURU DENEME BASARISIZ - DUR"; exit 1; }

say "=== 4) executeBuy (MetaMask'ta onay)"
OUT=$(cast send $VAULT "executeBuy($TUPLE)" "$PARAMS" $SIGN --rpc-url "$RPC_URL" 2>&1 | redact | tee -a "$LOG")
echo "$OUT" | grep -q "1 (success)" || { say "executeBuy BASARISIZ/IPTAL - DUR"; exit 1; }
TX=$(echo "$OUT" | awk '$1=="transactionHash"{print $2}')
say "executeBuy tx: https://sepolia.etherscan.io/tx/$TX"
say "executed(ME, requestId): $(cast call $VAULT 'executed(address,bytes32)(bool)' $ME $REQ --rpc-url "$RPC_URL")"
say "=== BITTI (alinan WETH: makbuzdaki SwapExecuted event'i)"
