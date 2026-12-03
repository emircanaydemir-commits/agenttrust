# UNISWAP_NOTES — T04 Uniswap doğrudan takas

Bu belge, Uniswap v3 üzerinde USDC → WETH doğrudan takasın test ağında nasıl yapıldığını anlatır.
Kullanılan uç noktalar QuoterV2 `quoteExactInputSingle` ve SwapRouter02 `exactInputSingle`.
Komutların hiçbirinde anahtar yok. RPC URL'si ve keystore adı yerel `.env` dosyasından okunur.

## Karar: ağ ve rota

| Alan | Değer |
|---|---|
| Ağ | **Ethereum Sepolia** (chainId `11155111`) |
| Rota | USDC → WETH, tek havuz, **fee 500 (0.05%)** |
| Havuz | `0x3289680dD4d6C10bb19b899729cda5eEF58AEfF1` (`factory.getPool(USDC, WETH, 500)` ile bulundu) |

Teklif ve takas her zaman aynı rotayı kullanır: aynı tokenlar, aynı fee, `sqrtPriceLimitX96 = 0`.

### Neden bu ağ? (3 Ara 2026'daki salt okuma ölçümleri)

| Ağ | En derin USDC/WETH havuzu | Not |
|---|---|---|
| Ethereum Sepolia | fee 500: ~54M USDC / ~100 WETH | En derin havuz. Alchemy RPC ve sepolia.etherscan.io erişilebilir. |
| Base Sepolia | fee 3000: ~22.7k USDC / ~7.7 WETH | Sığ. Ekibin ağından public RPC'ye ve basescan'e erişilemedi. |
| Unichain Sepolia | fee 10000: ~198k USDC / ~42 WETH | Yedek ağ. Public RPC çalışıyor. |

## Adresler (Ethereum Sepolia)

| Kontrat | Adres | Kaynak |
|---|---|---|
| UniswapV3Factory | `0x0227628f3F023bb0B980b67D528571c95c6DaC1c` | [deployments.json](https://developers.uniswap.org/deployments.json) |
| QuoterV2 | `0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3` | [deployments.json](https://developers.uniswap.org/deployments.json) |
| SwapRouter02 | `0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E` | [deployments.json](https://developers.uniswap.org/deployments.json) |
| WETH9 | `0xfff9976782d46cc05630d1f6ebab18b2324d6b14` | [Uniswap v3 Ethereum deployments → Wrapped Native Token](https://developers.uniswap.org/docs/protocols/v3/deployments/v3-ethereum-deployments) |
| USDC (Circle) | `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` | [Circle USDC contract addresses → Testnet](https://developers.circle.com/stablecoins/usdc-contract-addresses) |

Zincirde doğrulananlar:
- Beş adreste de `cast code` boş değil.
- USDC `decimals()` = 6, WETH `decimals()` = 18.
- Fee 500 havuzu için `liquidity()` = `17658344508324515`.

## Ortam

```bash
# .env dosyası ekrana basılmadan yüklenir. Hata çıktısındaki RPC anahtarı maskelenir.
set -a; . ~/agenttrust/.env; set +a        # RPC_URL, ME (cüzdan adresi), ACCOUNT (cast keystore adı)
redact() { sed -E 's#(/v2/|/v3/)[^/ "]+#\1***#g'; }

FACTORY=0x0227628f3F023bb0B980b67D528571c95c6DaC1c
QUOTER=0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3
ROUTER=0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E
WETH=0xfff9976782d46cc05630d1f6ebab18b2324d6b14
USDC=0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238
FEE=500
AMOUNT_IN=10000000   # 10 USDC (6 decimals)

cast chain-id --rpc-url "$RPC_URL" 2>&1 | redact   # 11155111 olmalı
```

İmzalayan hesap bir kez şöyle kaydedilir: `cast wallet import <ad> --interactive`.
Private key yalnızca bu etkileşimli komuta girilir. Komutlar her zaman `--account` ile çalıştırılır, `--private-key` hiç kullanılmaz.

## 1. Havuz ve teklif (salt okuma)

```bash
POOL=$(cast call $FACTORY "getPool(address,address,uint24)(address)" $USDC $WETH $FEE --rpc-url "$RPC_URL" 2>&1 | redact)
cast call $POOL "liquidity()(uint128)" --rpc-url "$RPC_URL" 2>&1 | redact

# QuoterV2 parametre sırası: tokenIn, tokenOut, amountIn, fee, sqrtPriceLimitX96
QUOTE=$(cast call $QUOTER \
  "quoteExactInputSingle((address,address,uint256,uint24,uint160))(uint256,uint160,uint32,uint256)" \
  "($USDC,$WETH,$AMOUNT_IN,$FEE,0)" --rpc-url "$RPC_URL" 2>&1 | redact | head -1 | awk '{print $1}')
MIN_OUT=$(( QUOTE * 99 / 100 ))   # %1 kayma payı
echo "quote=$QUOTE minOut=$MIN_OUT"
```

Örnek çıktı (blok 12264339, 10 USDC):

| Fee | amountOut (wei) | gasEstimate |
|---|---|---|
| 500 | `211348435743641` (≈ 0.000211348 WETH) | 94471 |
| 3000 | `211325242940647` | 95531 |

## 2. Approve

```bash
cast send $USDC "approve(address,uint256)" $ROUTER $AMOUNT_IN \
  --account $ACCOUNT --rpc-url "$RPC_URL" 2>&1 | redact
cast call $USDC "allowance(address,address)(uint256)" $ME $ROUTER --rpc-url "$RPC_URL" 2>&1 | redact
```

## 3. Kuru deneme (salt okuma)

```bash
# SwapRouter02 ExactInputSingleParams: tokenIn, tokenOut, fee, recipient, amountIn, amountOutMinimum, sqrtPriceLimitX96
# Eski SwapRouter'ın aksine bu struct'ta deadline YOK.
cast call $ROUTER "exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))(uint256)" \
  "($USDC,$WETH,$FEE,$ME,$AMOUNT_IN,$MIN_OUT,0)" --from $ME --rpc-url "$RPC_URL" 2>&1 | redact
```

## 4. Takas

```bash
cast call $WETH "balanceOf(address)(uint256)" $ME --rpc-url "$RPC_URL" 2>&1 | redact   # öncesi
cast send $ROUTER "exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))" \
  "($USDC,$WETH,$FEE,$ME,$AMOUNT_IN,$MIN_OUT,0)" --account $ACCOUNT --rpc-url "$RPC_URL" 2>&1 | redact
cast call $WETH "balanceOf(address)(uint256)" $ME --rpc-url "$RPC_URL" 2>&1 | redact   # sonrası
```

## Sonuç

| | Değer |
|---|---|
| Approve tx | _takastan sonra doldurulacak_ |
| Takas tx | _takastan sonra doldurulacak_ |
| amountIn | 10 USDC |
| amountOut | _takastan sonra doldurulacak_ |

## TradeVault için çıkarımlar (T11, T13)

- `ISwapRouter02.exactInputSingle` struct'ı 7 alanlıdır ve `deadline` içermez. TradeVault deadline'ı kendisi kontrol etmelidir; bu, CLAUDE.md'deki 5. kuralın gereğidir.
- QuoterV2 bir `view` fonksiyonu değildir. Değeri revert ederek döndürür, bu yüzden off-chain'de `eth_call` ile okunur. Teklif adaptörü (T11) viem `simulateContract` veya `call` kullanmalıdır.
- QuoterV2'deki parametre sırası (`amountIn, fee`) ile router'daki sıra (`fee, recipient, amountIn`) farklıdır. Tuple'ları kurarken dikkat edin.
- Test ağı fiyatları gerçek piyasayı yansıtmaz. Ölçümde 1 USDC, Ethereum Sepolia'da ≈ 2.1e13 wei, Base Sepolia'da ≈ 2.7e14 wei çıktı. `minOut` her zaman güncel tekliften hesaplanmalıdır.
