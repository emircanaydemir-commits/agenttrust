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

> Aşağıdaki adımlar ilk taslaktır: 10 USDC ve `--account` keystore ile yazılmıştı. Gerçek takas bunların yerine [hazır betikle](#hazır-takas-betiği) yapıldı: 5 USDC, imza MetaMask'ta `--browser` ile, keystore yok. Sonuçlar [Sonuç](#sonuç-4-ara-2026-emircan-gerçek-sepolia-işlemleri) bölümünde.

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

## Sonuç (4 Ara 2026, Emircan, gerçek Sepolia işlemleri)

Takas, [`docs/scripts/t04-direct-swap.sh`](scripts/t04-direct-swap.sh) ile yeni bir test hesabından yapıldı: `0x1CBA7da7EF26fA520D78f769241A884D9a90666a`. İmzalar MetaMask'ta (`--browser`) atıldı; private key kullanılmadı. Bakiyeler faucet'lerden geldi: Google Cloud Sepolia faucet'inden 0.05 ETH, faucet.circle.com'dan 20 USDC.

| | Değer |
|---|---|
| Approve tx | [`0xba6a68cc…8e4c65f`](https://sepolia.etherscan.io/tx/0xba6a68cc9ef353adff4231c4326d9c910f1be142068723ad7a5ff213f8e4c65f): status 1, blok 12265369 (00:15:24 TRT), gas 137,757 |
| Takas tx | [`0xde94e5dd…ac3b702d`](https://sepolia.etherscan.io/tx/0xde94e5dd6e22f0bb55ddf42449d6465e2b9767465834ed5e3e4ae818ac3b702d): status 1, blok 12265384 (00:18:48 TRT), gas 251,119 |
| Rota | USDC → WETH, SwapRouter02 `exactInputSingle`, fee 500, `sqrtPriceLimitX96 = 0` |
| amountIn | 5 USDC (`5000000`) |
| QuoterV2 teklifi (blok 12265371) | `105629651493323` wei |
| amountOutMinimum | `104573354978389` wei (teklif × 99/100) |
| amountOut | **`105629651493323` wei**: teklifle birebir aynı (≈47,335 USDC/ETH test havuzu fiyatı) |
| Bakiye (öncesi → sonrası) | USDC 20 → 15, WETH 0 → 0.000105629651493323 |

Not: Bu tablodaki bakiye ve allowance değerleri takastan sonra `cast` ile zincirden ayrıca okundu.

### Gözlem: genel RPC gecikmesi

`ethereum-sepolia-rpc.publicnode.com`, yük dengeleyicinin arkasında birden çok düğüm çalıştırıyor. Bu yüzden bir işlemin makbuzu geldikten hemen sonraki okuma, bir blok geride kalmış bir düğüme düşebiliyor:
- Betiğin ilk sürümü approve'dan hemen sonra allowance'ı `0` okudu ve durdu. Approve aslında başarılıydı.
- Takastan sonra WETH bakiyesi de bir an `0` okundu.

Bu yüzden betik artık şöyle çalışıyor:
- Allowance zaten yeterliyse approve adımını atlar.
- İşlemden sonraki okumaları birkaç kez yeniden dener.

Uygulama için çıkarım: UI, takas sonrası bakiyeyi makbuzdaki event'lerden ya da makbuzun blok numarasıyla (`blockNumber`) okumalıdır; "latest" ile okumamalıdır.

## Route decision (3 Dec 2026, 22:15 TRT, Emircan)

**We stay on Ethereum Sepolia · Uniswap v3 · USDC/WETH · fee 500.** `lib/uniswap/config.ts` does not change.

Why:
- It is the deepest USDC/WETH pool on any candidate testnet: ≈54M USDC / ≈100 WETH (see the table below).
- The addresses are verified on-chain and come from official sources.
- Cuma's TradeVault fork test (T13) passes on this route.
- Base Sepolia fee 3000 is closer to the market price (≈3,640 USDC/ETH) but much shallower. From our network it is reachable only through Alchemy.

Demo rule:
- **The testnet pool price is ≈47k USDC/ETH. In the demo, the max price is set from the quote.**
- The UI shows the market price (CoinGecko) and the test pool price as two separately labelled values. It never mixes them.

## Test ağı havuz fiyatı ölçümü (3 Ara 2026, ~21:45 TRT, salt okuma)

Her satır, QuoterV2 `quoteExactInputSingle` ile alınan 5 USDC → WETH teklifidir. Fiyat şöyle hesaplanır: `5e18 / quote` = USDC/ETH.

| Ağ | Fee | Havuz | liquidity | Havuzdaki USDC | Havuzdaki WETH | 5 USDC teklifi (wei) | USDC/ETH |
|---|---|---|---|---|---|---|---|
| Ethereum Sepolia | 100 | `0xFeEd501c2B21D315F04946F85fC6416B640240b5` | 1050133313994299 | 525,338 | 3.405 | 105770909167938 | ≈47,272 |
| Ethereum Sepolia | **500** | `0x3289680dD4d6C10bb19b899729cda5eEF58AEfF1` | 17658344508324515 | 54,185,033 | 100.729 | 105722226776051 | ≈47,294 |
| Ethereum Sepolia | 3000 | `0x6Ce0896eAE6D4BD668fDe41BB784548fb8F59b50` | 8797499961326878 | 3,861,586 | 54.666 | 105666818155730 | ≈47,319 |
| Ethereum Sepolia | 10000 | `0x6418EEC70f50913ff0d756B48d32Ce7C02b47C47` | 438501240155333006 | 38,310,998 | 1056.502 | 104218877165321 | ≈47,976 |
| Base Sepolia | 100 | `0x57183717A087d2fe3Ad890873877244c3B96156c` | 4748642415531 | 155 | 0.044 | 1913127885441954 | ≈2,614 |
| Base Sepolia | 500 | `0x94bfc0574FF48E92cE43d495376C477B1d0EEeC0` | 644235258608 | 475 | 0.030 | 1291060375091416 | ≈3,873 |
| Base Sepolia | 3000 | `0x46880b404CD35c165EDdefF7421019F8dD25F4Ad` | 534737616339652 | 22,710 | 7.755 | 1374510045289539 | ≈3,638 |
| Base Sepolia | 10000 | `0x4664755562152EDDa3a3073850FB62835451926a` | 57734017049 | 13 | 0.020 | 523166226417528 | ≈9,557 |
| Unichain Sepolia | 100 | `0xE87b0A6C6611119deCF5C4e9203E1c46F561BdAE` | 253859995200226 | 44,138 | 3.698 | 166166462861347 | ≈30,090 |
| Unichain Sepolia | 500 | `0xBeAD5792bB6C299AB11Eaa425aC3fE11ebA47b3B` | 17229229830758 | 3,545 | 2.578 | 165728616886051 | ≈30,170 |
| Unichain Sepolia | 3000 | `0x8F463126bBEA80A10DF9Bf6FF5455B6B0292B34e` | 66007880398556 | 14,044 | 12.504 | 165027764636496 | ≈30,298 |
| Unichain Sepolia | 10000 | `0xa88bF2bF5583b386B19E73D1a26A5Ab0Fa90f12D` | 1136080307623021 | 198,709 | 42.448 | 189052146574638 | ≈26,448 |

Bulgular:
- Seçilen rotada (Sepolia, fee 500) fiyat ≈47,300 USDC/ETH. Bu, piyasa fiyatının yaklaşık 30 katı.
- Kullanıcı gerçekçi bir maksimum fiyat girerse (ör. 3,200) `priceFloor` teklifin çok üstünde kalır ve Cost ajanı her seferinde veto eder.
- Piyasaya en yakın rota Base Sepolia fee 3000 (≈3,640). Havuzda yaklaşık 22.7k USDC ve 7.75 WETH var; küçük demo tutarları için yeterli.
- Base Sepolia'nın public RPC'si ve basescan bu ağdan erişilemiyor. Ölçüm Alchemy üzerinden yapıldı.
- Rota ve config değiştirilmedi. Karar ekipte.

## Hazır takas betiği

Bütün adımlar tek betikte toplandı: teklif, approve, kuru deneme, takas ve öncesi/sonrası bakiye. Dosya: [`docs/scripts/t04-direct-swap.sh`](scripts/t04-direct-swap.sh).

Çalıştırmak için: `ENV_FILE=/path/to/.env bash docs/scripts/t04-direct-swap.sh`. Ardından tarayıcıda `http://127.0.0.1:9545` adresini açın ve MetaMask'ta iki kez onay verin.

Betikte private key ya da keystore kullanılmaz; imza her zaman MetaMask'ta atılır.

## Araç notu: Foundry `--browser` cüzdanı (Uniswap ile ilgili değil)

`cast send --browser` ile imzalarken sayfa `http://127.0.0.1:9545` adresinden açılmalıdır.
Sayfa `localhost:9545`'ten açılırsa, API çağrıları `127.0.0.1:9545`'e gittiği için CORS hatası alır ve sayfa "Session ended" gösterir.
Bağlantı belirli bir süre içinde kurulmazsa `cast` "Wallet connection timeout" verir ve hiçbir işlem gönderilmez.

## TradeVault için çıkarımlar (T11, T13)

- `ISwapRouter02.exactInputSingle` struct'ı 7 alanlıdır ve `deadline` içermez. TradeVault deadline'ı kendisi kontrol etmelidir; bu, CLAUDE.md'deki 5. kuralın gereğidir.
- QuoterV2 bir `view` fonksiyonu değildir. Değeri revert ederek döndürür, bu yüzden off-chain'de `eth_call` ile okunur. Teklif adaptörü (T11) viem `simulateContract` veya `call` kullanmalıdır.
- QuoterV2'deki parametre sırası (`amountIn, fee`) ile router'daki sıra (`fee, recipient, amountIn`) farklıdır. Tuple'ları kurarken dikkat edin.
- Test ağı fiyatları gerçek piyasayı yansıtmaz. Ölçümde 1 USDC, Ethereum Sepolia'da ≈ 2.1e13 wei, Base Sepolia'da ≈ 2.7e14 wei çıktı. `minOut` her zaman güncel tekliften hesaplanmalıdır.
