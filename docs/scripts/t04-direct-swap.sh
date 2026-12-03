#!/bin/bash
# T04: USDC -> WETH direct swap on Ethereum Sepolia via SwapRouter02, signed in MetaMask (--browser).
# No private key / keystore is used. RPC key is redacted from all output.
#
# Usage:
#   ENV_FILE=/path/to/.env bash docs/scripts/t04-direct-swap.sh
#   The .env (never committed) needs: RPC_URL=<Ethereum Sepolia RPC>  ME=<signer wallet address>
#   When the script prints "APPROVE", open http://127.0.0.1:9545 (NOT localhost:9545 -> CORS / "Session ended"),
#   connect MetaMask with the ME account on Sepolia, then confirm twice: approve 5 USDC, then the swap.
#   Guards: refuses the leaked old wallet, needs >= 5 USDC + some Sepolia ETH, stops if the signer != ME.
export PATH="$HOME/.foundry/bin:$PATH"
ENV_FILE="${ENV_FILE:-$HOME/agenttrust/.env}"
set -a; . "$ENV_FILE"; set +a
LOG="${LOG:-/tmp/t04-swap.log}"; : > "$LOG"
redact() { sed -E 's#(/v2/|/v3/)[^/ "]+#\1***#g'; }
say() { echo "$*" | redact | tee -a $LOG; }
lc() { echo "$1" | tr 'A-F' 'a-f'; }

FACTORY=0x0227628f3F023bb0B980b67D528571c95c6DaC1c
QUOTER=0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3
ROUTER=0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E
WETH=0xfff9976782d46cc05630d1f6ebab18b2324d6b14
USDC=0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238
FEE=500
AMOUNT_IN=5000000    # 5 USDC
OLD=0xfaf28fc4aaef0e111a11e5055a30a9436bcfbb66   # leaked wallet, must NOT be used
SIGN="--browser --browser-disable-open --browser-port 9545"

# --- guards ---
[[ "$ME" =~ ^0x[0-9a-fA-F]{40}$ ]] || { say "ME gecersiz - .env'de ME=<yeni hesap adresi> olmali - DUR"; exit 1; }
[ "$(lc $ME)" = "$OLD" ] && { say "ME hala ESKI (sizmis) cuzdan 0xFAf2...Bb66 - .env'de ME'yi yeni hesapla degistir - DUR"; exit 1; }
[ "$(cast chain-id --rpc-url "$RPC_URL" 2>/dev/null)" = "11155111" ] || { say "SEPOLIA DEGIL - DUR"; exit 1; }
say "=== hesap: ${ME:0:6}...${ME: -4}  (yeni hesap)"

ETHB=$(cast balance $ME --rpc-url "$RPC_URL" 2>/dev/null)
USDCB=$(cast call $USDC 'balanceOf(address)(uint256)' $ME --rpc-url "$RPC_URL" 2>/dev/null | awk '{print $1}')
WETH0=$(cast call $WETH 'balanceOf(address)(uint256)' $ME --rpc-url "$RPC_URL" 2>/dev/null | awk '{print $1}')
say "=== ONCESI  ETH(wei)=$ETHB  USDC=$USDCB  WETH=$WETH0"
[ "${ETHB:-0}" -gt 0 ] 2>/dev/null || { say "Yeni hesapta Sepolia ETH yok (gas) - DUR"; exit 1; }
[ "${USDCB:-0}" -ge $AMOUNT_IN ] 2>/dev/null || { say "Yeni hesapta 5 USDC yok - DUR"; exit 1; }

say "=== 1) TEKLIF"
QUOTE=$(cast call $QUOTER "quoteExactInputSingle((address,address,uint256,uint24,uint160))(uint256,uint160,uint32,uint256)" \
  "($USDC,$WETH,$AMOUNT_IN,$FEE,0)" --rpc-url "$RPC_URL" 2>&1 | redact | head -1 | awk '{print $1}')
[[ "$QUOTE" =~ ^[0-9]+$ ]] && [ "$QUOTE" -gt 0 ] || { say "TEKLIF YOK - DUR"; exit 1; }
MIN_OUT=$(( QUOTE * 99 / 100 ))
say "quote=$QUOTE minOut=$MIN_OUT block=$(cast block-number --rpc-url "$RPC_URL" 2>&1 | redact)"

send() {  # $1 = label, rest = cast send args; checks signer == ME
  local OUT; OUT=$(cast send "${@:2}" $SIGN --rpc-url "$RPC_URL" 2>&1 | redact | tee -a $LOG)
  echo "$OUT" | grep -E "status|transactionHash|from" | head -5
  local FROM=$(echo "$OUT" | awk '$1=="from"{print $2}')
  local TX=$(echo "$OUT" | awk '$1=="transactionHash"{print $2}')
  echo "$OUT" | grep -q "1 (success)" || { say "$1 BASARISIZ/IPTAL - DUR"; exit 1; }
  [ -n "$FROM" ] && [ "$(lc $FROM)" != "$(lc $ME)" ] && { say "$1 YANLIS HESAPLA imzalandi ($FROM) - DUR"; exit 1; }
  say "$1 tx: https://sepolia.etherscan.io/tx/$TX"
}

say "=== 2) APPROVE 5 USDC -> SwapRouter02 0x3bFA...e48E  (SIMDI http://127.0.0.1:9545 ac)"
# Public RPCs can lag a block behind the receipt, so post-tx reads are retried.
alw() { cast call $USDC 'allowance(address,address)(uint256)' $ME $ROUTER --rpc-url "$RPC_URL" 2>/dev/null | awk '{print $1}'; }
ALW=$(alw)
if [ "${ALW:-0}" -ge $AMOUNT_IN ] 2>/dev/null; then say "allowance zaten $ALW - approve atlandi"; else
  send APPROVE $USDC "approve(address,uint256)" $ROUTER $AMOUNT_IN
  for i in 1 2 3 4 5 6; do ALW=$(alw); [ "${ALW:-0}" -ge $AMOUNT_IN ] 2>/dev/null && break; sleep 5; done
fi
say "allowance: $ALW"
[ "${ALW:-0}" -ge $AMOUNT_IN ] || { say "allowance yetersiz - DUR"; exit 1; }

say "=== 3) KURU DENEME"
DRY=$(cast call $ROUTER "exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))(uint256)" \
  "($USDC,$WETH,$FEE,$ME,$AMOUNT_IN,$MIN_OUT,0)" --from $ME --rpc-url "$RPC_URL" 2>&1 | redact)
say "dry-run amountOut: $DRY"
echo "$DRY" | grep -qiE "error|revert" && { say "KURU DENEME BASARISIZ - DUR"; exit 1; }

say "=== 4) TAKAS exactInputSingle (MetaMask'ta 2. onay)"
send SWAP $ROUTER "exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))" \
  "($USDC,$WETH,$FEE,$ME,$AMOUNT_IN,$MIN_OUT,0)"

for i in 1 2 3 4 5 6; do
  WETH1=$(cast call $WETH 'balanceOf(address)(uint256)' $ME --rpc-url "$RPC_URL" 2>/dev/null | awk '{print $1}')
  [ "${WETH1:-0}" -gt "${WETH0:-0}" ] 2>/dev/null && break; sleep 5
done
USDC1=$(cast call $USDC 'balanceOf(address)(uint256)' $ME --rpc-url "$RPC_URL" 2>/dev/null | awk '{print $1}')
say "=== SONRASI  USDC=$USDC1  WETH: $WETH0 -> $WETH1  (alinan: $((WETH1 - WETH0)) wei)"
say "=== BITTI"
