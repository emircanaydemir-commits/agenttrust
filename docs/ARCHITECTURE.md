# AgentTrust — Ana Mimari

> **Belgenin amacı:** Ürünün teknik iskeletini tanımlar: kullanılacak teknolojiler, dosya yapısı, bileşenler, veri formatları, kontrat arayüzü, manuel ve otonom akışlar. Görev dağılımı ve promptlar bu belgeye göre hazırlanır.
>
> **Bağlı belgeler:**
> - `AgentTrust_Proje_Kapsami_Guncel.md`: Ürün kuralları. Kapsam veya oylama konusunda çelişki olursa **o belge geçerlidir.**
> - `AgentTrust_Gun_Gun_Plan.md`: Zaman planı.
>
> **Durum:** Taslak v1. Üç karar 3 Aralık 17:00 Uniswap oturumundan sonra kesinleşecek: test ağı, router ve piyasa veri sağlayıcısı. Mimari bu üç seçimden bağımsız kurulmuştur; seçim sonrası yalnızca ilgili adaptör ve config dosyaları değişir.

---

## İçindekiler

1. Mimariye genel bakış
2. Teknolojiler
3. Repo ve dosya yapısı
4. Ortak veri formatları (TypeScript)
5. Sayısal kurallar ve fiyat matematiği
6. Akıllı kontrat: TradeVault
7. Backend: veri, teklif, ajanlar, karar motoru
8. Frontend: ekranlar ve durumlar
9. Manuel akış (uçtan uca)
10. Otonom mod (Faz 2)
11. Ortam değişkenleri ve gizli bilgiler
12. Test stratejisi
13. Fazlar ve bağımlılıklar
14. Açık kararlar ve varsayılanlar
15. Değişmez kurallar

---

## 1. Mimariye genel bakış

```text
┌──────────────────────────── KULLANICI TARAYICISI ────────────────────────────┐
│  Next.js arayüzü (React)                                                     │
│  ├─ Manuel ekran: koşul formu → ajan kartları → onay özeti → işlem durumu    │
│  ├─ Otonom ekran: politika formu → çalışma durumu → işlem günlüğü → iptal   │
│  └─ Cüzdan: RainbowKit + wagmi/viem (MetaMask vb., test cüzdanı)             │
└───────────────┬───────────────────────────────────────────┬──────────────────┘
                │ HTTP (JSON)                               │ İmzalı işlemler
                ▼                                           ▼
┌──────────── BACKEND (Next.js API) ────────────┐   ┌──────── TEST AĞI ────────┐
│ /api/analyze                                  │   │ USDC (ERC-20)            │
│  ├─ Piyasa verisi sağlayıcısı (gerçek piyasa) │   │ WETH (ERC-20)            │
│  ├─ Uniswap teklif (QuoterV2, zincir okuma) ──┼──►│ Uniswap QuoterV2         │
│  ├─ Market / Risk / Cost ajanları             │   │ Uniswap SwapRouter02     │
│  ├─ Karar motoru (deterministik)              │   │ TradeVault (bizim)       │
│  └─ Açıklama katmanı (LLM, opsiyonel)         │   └──────────▲───────────────┘
│ /api/autonomous/*  (Faz 2)                    │              │
└───────────────────────────────────────────────┘              │
┌──────────── OTONOM ÇALIŞTIRICI (Faz 2) ───────┐              │
│ scripts/autonomous-runner.ts                  │  executeBuyFor (ajan cüzdanı)
│  periyodik analiz → karar → TradeVault çağrısı├──────────────┘
└───────────────────────────────────────────────┘
```

**Temel ilkeler:**
- **Karar kodda, imza kullanıcıda, sınır kontratta.** Backend analiz yapar ama işlem gönderemez (manuel modda). İşlemi kullanıcı imzalar. Sınırları TradeVault uygular.
- **Her dış bağımlılık bir adaptörün arkasında:** piyasa verisi, teklif, router, LLM. Seçim değişirse tek dosya değişir.
- **Şüphede `NO_TRADE`.** Eksik, eski veya bozuk her veri işlem yapmamakla sonuçlanır.

---

## 2. Teknolojiler

| Katman | Teknoloji | Neden / Not |
|---|---|---|
| Repo şablonu | **Scaffold-ETH 2** (Foundry sürümü) | Next.js + Foundry + wagmi hazır gelir; kontrat deploy edilince arayüz ABI'yi otomatik alır. Hazır şablon kullanımı kurallara uygun |
| Paket yöneticisi | **Yarn** (SE2 varsayılanı), Node.js **20+** | Monorepo (çoklu paket) yönetimi |
| Akıllı kontrat dili | **Solidity ^0.8.24** | |
| Kontrat geliştirme/test | **Foundry** (`forge`, `cast`, `anvil`) | Hızlı test, test ağı fork testi |
| Kontrat kütüphanesi | **OpenZeppelin Contracts v5**: `SafeERC20`, `Ownable2Step`, `Pausable`, `ReentrancyGuard` | Güvenli token transferi ve yetki |
| Frontend | **Next.js (App Router) + React + TypeScript** | SE2 varsayılanı |
| Arayüz stili | **Tailwind CSS + daisyUI** | SE2 varsayılanı; ekstra UI kütüphanesi eklenmez |
| Cüzdan bağlantısı | **RainbowKit + wagmi + viem** | SE2 varsayılanı |
| Backend | **Next.js API Routes** (Node runtime) | Ayrı sunucu yok, tek proje |
| Girdi doğrulama | **zod** | API girdisi ve ortam değişkenleri |
| Backend testleri | **Vitest** | Karar motoru, ajanlar, fiyat matematiği |
| Piyasa verisi | **CoinGecko** `/coins/markets` (önerilen) | Tek çağrıda fiyat, 24s değişim, 24s high/low ve son güncelleme zamanı. Karar 3 Ara |
| Uniswap teklifi | **Uniswap v3 QuoterV2** (viem ile zincirden okuma) | API anahtarı gerekmez. **Teklif ve takas her zaman aynı rotadan** yapılır: v3 havuzu kullanılıyorsa QuoterV2 (takas SwapRouter02 ya da Universal Router'ın v3 komutuyla). Yedek rota v4 havuzuna geçerse teklif de v4 Quoter'dan alınır |
| Uniswap takası | **SwapRouter02 `exactInputSingle`** (öncelikli) | Universal Router + Permit2 yedek seçenek |
| LLM açıklaması | **Claude API** (`@anthropic-ai/sdk`), hızlı ve ucuz bir model (ör. `claude-haiku-5-5`) | Opsiyonel. Hata olursa şablon metin kullanılır. Kararı etkilemez |
| Otonom çalıştırıcı (Faz 2) | **tsx** ile çalışan TypeScript scripti | Ayrı sunucu gerektirmez, yerelde çalışır |
| Kaynak kontrol | **GitHub** public repo | Hackathon kuralı |
| Yayınlama (opsiyonel) | **Vercel** | Demo yerelde de yapılabilir. Otonom çalıştırıcı Vercel'de çalışmaz, yerelde çalışır |

**Eklenmeyecekler:** Veritabanı (gerekirse JSON dosyası), ayrı backend sunucusu, Redux benzeri durum yönetimi, ikinci UI kütüphanesi, Hardhat (Foundry varken).

---

## 3. Repo ve dosya yapısı

> Scaffold-ETH 2'nin kendi klasör yapısı korunur; aşağıdaki dosyalar onun içine eklenir. SE2'nin varsayılan örnek kontratı (`YourContract`) ve örnek sayfaları silinir.

```text
agenttrust/
├─ README.md                      # Proje açıklaması, kurulum, kontrat adresi, Uniswap kod satırı linkleri
├─ FEEDBACK.md                    # Uniswap geri bildirimi (zorunlu)
├─ CLAUDE.md                      # AI kodlama asistanları için kısa kurallar (≤200 satır)
├─ .gitignore                     # .env, .env.local, .data/, broadcast/, cache/ dahil
├─ docs/
│  ├─ SCOPE.md                    # = AgentTrust_Proje_Kapsami_Guncel.md
│  ├─ ARCHITECTURE.md             # = bu belge
│  └─ DEMO.md                     # Demo senaryosu ve video metni
│
├─ packages/
│  ├─ shared/
│  │  └─ vectors/
│  │     └─ price-math.json       # Ortak test vektörleri: Solidity ve TS aynı sonuçları vermeli
│  │
│  ├─ foundry/                    # ── AKILLI KONTRAT ──
│  │  ├─ contracts/
│  │  │  ├─ TradeVault.sol                    # Ana kontrat
│  │  │  ├─ interfaces/
│  │  │  │  ├─ ITradeVault.sol                # Ortak arayüz (KİLİTLİ)
│  │  │  │  └─ ISwapRouter02.sol              # Uniswap router arayüzü (resmi kaynaktan)
│  │  │  ├─ adapters/
│  │  │  │  ├─ SwapRouter02Adapter.sol        # Öncelikli router bağlantısı (abstract)
│  │  │  │  └─ UniversalRouterAdapter.sol     # SADECE gerekirse yazılır
│  │  │  ├─ libraries/
│  │  │  │  └─ PriceMath.sol                  # priceFloor, userApprovedMinOut, ceilDiv
│  │  │  └─ mocks/                            # Sadece testler için
│  │  │     ├─ MockERC20.sol
│  │  │     └─ MockSwapRouter.sol             # Ayarlanabilir çıktı veren sahte router
│  │  ├─ script/
│  │  │  └─ DeployTradeVault.s.sol            # Test ağına deploy
│  │  ├─ test/
│  │  │  ├─ PriceMath.t.sol
│  │  │  ├─ TradeVault.t.sol                  # Manuel mod testleri (mock router)
│  │  │  ├─ TradeVaultAutonomous.t.sol        # Faz 2
│  │  │  └─ TradeVaultFork.t.sol              # Test ağı fork'u üzerinde gerçek Uniswap ile
│  │  ├─ .env.example
│  │  └─ foundry.toml
│  │
│  └─ nextjs/                     # ── FRONTEND + BACKEND ──
│     ├─ app/
│     │  ├─ page.tsx                          # Manuel işlem ekranı
│     │  ├─ autonomous/page.tsx               # Otonom mod ekranı (Faz 2)
│     │  └─ api/
│     │     ├─ analyze/route.ts               # POST: analiz + karar
│     │     ├─ health/route.ts                # GET: veri kaynağı/teklif erişilebilir mi
│     │     └─ autonomous/
│     │        └─ log/route.ts                # GET: otonom işlem günlüğü (Faz 2)
│     ├─ components/agenttrust/
│     │  ├─ ConditionsForm.tsx                # Tutar, maks. fiyat, risk, kayma
│     │  ├─ AgentCard.tsx                     # Tek ajanın oyu, metrikleri, gerekçesi
│     │  ├─ DecisionPanel.tsx                 # PROPOSED / NO_TRADE + gerekçe kodları
│     │  ├─ MarketWarning.tsx                 # Market NO/ABSTAIN uyarısı + onay kutusu
│     │  ├─ PricePanel.tsx                    # Piyasa fiyatı / teklif edilen alış fiyatı
│     │  ├─ ApprovalSummary.tsx               # İmzalanacak değerlerin birebir özeti
│     │  ├─ TxStatus.tsx                      # Gönderildi / onaylandı / reddedildi
│     │  ├─ DecisionReceipt.tsx               # Karar özeti (makbuz)
│     │  └─ autonomous/                       # Faz 2
│     │     ├─ PolicyForm.tsx
│     │     ├─ RunnerStatus.tsx
│     │     └─ ActivityLog.tsx
│     ├─ hooks/agenttrust/
│     │  ├─ useAnalysis.ts                    # /api/analyze çağrısı
│     │  ├─ useUsdcAllowance.ts               # allowance oku + approve
│     │  ├─ useExecuteBuy.ts                  # executeBuy simülasyon + gönderim + receipt
│     │  └─ useTradeFlow.ts                   # Durum makinesi (bölüm 8)
│     ├─ lib/
│     │  ├─ types.ts                          # Ortak tipler (KİLİTLİ, bölüm 4)
│     │  ├─ constants.ts                      # Eşikler, süreler, sınırlar
│     │  ├─ time.ts                           # Unix saniye yardımcıları
│     │  ├─ ids.ts                            # requestId / analysisId üretimi
│     │  ├─ env.ts                            # zod ile ortam değişkeni doğrulama
│     │  ├─ pricing/math.ts                   # PriceMath.sol'un TS eşi
│     │  ├─ market-data/
│     │  │  ├─ provider.ts                    # MarketDataProvider arayüzü
│     │  │  ├─ coingecko.ts                   # Seçilen sağlayıcı
│     │  │  └─ mock.ts                        # Testler ve geliştirme için sahte veri
│     │  ├─ uniswap/
│     │  │  ├─ config.ts                      # Ağ, token, havuz, quoter, router adresleri
│     │  │  ├─ quote.ts                       # QuoterV2 ile teklif
│     │  │  ├─ twap.ts                        # Havuzun 30 dk ortalama fiyatı (pool.observe)
│     │  │  └─ mock.ts
│     │  ├─ agents/
│     │  │  ├─ market.ts
│     │  │  ├─ risk.ts
│     │  │  └─ cost.ts
│     │  ├─ decision/engine.ts                # Oylama ve veto kuralları
│     │  ├─ explain/
│     │  │  ├─ templates.ts                   # Şablon gerekçeler (varsayılan)
│     │  │  └─ llm.ts                         # Claude ile açıklama (opsiyonel)
│     │  ├─ analysis/analyze.ts               # Tüm analizi yöneten fonksiyon
│     │  └─ autonomous/                       # Faz 2
│     │     ├─ runner-core.ts
│     │     └─ log-store.ts                   # .data/autonomous-log.json
│     ├─ scripts/
│     │  └─ autonomous-runner.ts              # Faz 2: `yarn runner`
│     ├─ __tests__/
│     │  ├─ decision-engine.test.ts
│     │  ├─ agents.test.ts
│     │  ├─ price-math.test.ts                # shared/vectors kullanır
│     │  └─ analyze.test.ts
│     ├─ contracts/deployedContracts.ts       # SE2 otomatik üretir, elle düzenlenmez
│     └─ .env.example
```

**Dosya sahipliği kuralı:** Görevler dosya bazında dağıtılır. Aynı anda iki kişi aynı dosyayı düzenlemez. **KİLİTLİ** işaretli dosyalar (`ITradeVault.sol`, `lib/types.ts`) ilk saatte yazılır ve ekip onayı olmadan değiştirilmez.

---

## 4. Ortak veri formatları (TypeScript)

> `packages/nextjs/lib/types.ts` — **KİLİTLİ.** Token miktarları JSON'da **string** (ham birim), kodda **`bigint`**. Zaman alanları **Unix saniye** (tam sayı).

```ts
// ── Temel ─────────────────────────────────────────────
export type RiskProfile = "low" | "medium" | "high";
export type Vote = "YES" | "NO" | "ABSTAIN";
export type AgentName = "market" | "risk" | "cost";
export type Mode = "manual" | "autonomous";

export type ReasonCode =
  | "RISK_VETO" | "COST_VETO" | "MARKET_REQUIRED"      // MARKET_REQUIRED: sadece otonom modda
  | "STALE_MARKET_DATA" | "STALE_QUOTE" | "INVALID_DATA"
  | "MISSING_AGENT" | "DUPLICATE_AGENT"
  | "QUOTE_UNAVAILABLE" | "MARKET_DATA_UNAVAILABLE"
  | "OK";

// ── Kullanıcı girdisi ─────────────────────────────────
export interface UserConditions {
  amountInUsdc6: string;        // ör. "100000000" = 100 USDC
  maxUsdcPerEthX6: string;      // ör. "3200000000" = 3.200 USDC / ETH
  riskProfile: RiskProfile;
  maxSlippageBps: number;       // 0..500
}

export interface AnalyzeRequest {
  conditions: UserConditions;
  userAddress: `0x${string}`;
  chainId: number;
  requestId?: `0x${string}`;    // Yeniden analizde aynı niyet için gönderilir
  mode?: Mode;                  // Varsayılan "manual"
}

// ── Veri kaynakları ───────────────────────────────────
export interface MarketSnapshot {
  source: string;               // ör. "coingecko"
  priceUsdX8: string;           // Gerçek piyasa fiyatı, 8 ondalık
  change24hBps: number;         // 24 saatlik değişim (BPS, işaretli)
  high24hUsdX8: string;
  low24hUsdX8: string;
  observedAtUnixSeconds: number;  // Sağlayıcının verdiği güncellenme zamanı
  receivedAtUnixSeconds: number;  // Bizim aldığımız zaman
}

export interface Quote {
  quoteId: string;
  chainId: number;
  tokenIn: `0x${string}`;       // USDC
  tokenOut: `0x${string}`;      // WETH
  poolFee: number;              // ör. 500 / 3000
  amountInUsdc6: string;
  quoteOutWethWei: string;
  quotedUsdcPerEthX6: string;   // "Teklif edilen alış fiyatı"
  quotedAtUnixSeconds: number;
  quoteExpiresAtUnixSeconds: number;
}

// ── Ajan çıktısı ──────────────────────────────────────
export interface AgentResult {
  agent: AgentName;
  vote: Vote;
  metrics: Record<string, string | number>;  // Ajana özgü ölçümler ve eşikler
  reasonCode: ReasonCode;
  reasonFacts: string[];        // Şablon/LLM metninin dayandığı kısa gerçekler
  observedAtUnixSeconds: number;
}

// ── Karar ─────────────────────────────────────────────
export type Decision = "PROPOSED" | "NO_TRADE";

export interface DecisionResult {
  decision: Decision;
  reasonCodes: ReasonCode[];    // Çift veto: ["RISK_VETO", "COST_VETO"]
  marketWarning: boolean;       // Market NO/ABSTAIN ve manuel mod
  yesCount: number;
  noCount: number;
  abstainCount: number;
}

// ── İmzalanacak parametreler (ITradeVault.BuyParams ile birebir) ──
export interface BuyParams {
  requestId: `0x${string}`;     // bytes32
  amountIn: string;             // USDC 6
  maxUsdcPerEthX6: string;
  quoteOut: string;             // WETH wei
  maxSlippageBps: number;
  deadline: number;             // Unix saniye
}

export interface MinOuts {
  priceFloorMinOutWethWei: string;
  userApprovedMinOutWethWei: string;
  effectiveMinOutWethWei: string;
}

// ── /api/analyze cevabı ───────────────────────────────
export interface AnalysisResult {
  requestId: `0x${string}`;
  analysisId: string;
  mode: Mode;
  conditions: UserConditions;
  market: MarketSnapshot | null;
  quote: Quote | null;
  agents: AgentResult[];        // Her zaman 3 eleman, sırası: market, risk, cost
  decision: DecisionResult;
  explanation: { text: string; source: "template" | "llm" };
  buyParams: BuyParams | null;  // Sadece PROPOSED ise dolu
  minOuts: MinOuts | null;
  validUntilUnixSeconds: number; // min(veri tazeliği sınırı, quote süresi)
  createdAtUnixSeconds: number;
}

// ── İşlem sonucu ──────────────────────────────────────
export interface TradeResult {
  status: "CONFIRMED" | "CONTRACT_REVERTED" | "USER_REJECTED";
  txHash?: `0x${string}`;
  blockNumber?: string;
  amountOutWethWei?: string;
  revertReason?: string;
}
```

---

## 5. Sayısal kurallar ve fiyat matematiği

### 5.1 Birimler
| Değer | Birim | Örnek |
|---|---|---|
| USDC miktarı | 6 ondalık | 100 USDC = `100000000` |
| WETH miktarı | 18 ondalık (wei) | 0,01 WETH = `10000000000000000` |
| USDC/ETH fiyatı (kontrat) | 6 ondalık (`X6`) | 3.200 = `3200000000` |
| Piyasa fiyatı (backend) | 8 ondalık (`X8`) | 3.200,5 = `320050000000` |
| Oranlar | BPS (1 BPS = %0,01) | %1 = `100` |
| Zaman | Unix saniye | `1765000000` |

**Kural:** Token miktarı ve fiyat hesabında JavaScript `number` **kullanılmaz**, `bigint` kullanılır. `number` sadece BPS ve zaman için kullanılır.

### 5.2 Formüller (Solidity ve TypeScript'te birebir aynı)

```text
ceilDiv(a, b) = (a + b - 1) / b

priceFloorMinOut   = ceilDiv(amountIn * 1e18, maxUsdcPerEthX6)
userApprovedMinOut = ceilDiv(quoteOut * (10_000 - maxSlippageBps), 10_000)
effectiveMinOut    = max(priceFloorMinOut, userApprovedMinOut)

quotedUsdcPerEthX6 = ceilDiv(amountIn * 1e18, quoteOut)      // "Teklif edilen alış fiyatı"
```

Örnek: `amountIn = 20 USDC (20_000_000)`, `maxUsdcPerEthX6 = 3_000_000_000` → `priceFloorMinOut = 6_666_666_666_666_667` wei.

### 5.3 Ortak test vektörleri
`packages/shared/vectors/price-math.json` içinde en az 10 örnek bulunur (normal, sınır, yuvarlama, 0 kayma, 500 BPS kayma). Hem `PriceMath.t.sol` hem `price-math.test.ts` aynı dosyayı okur ve aynı sonucu vermek zorundadır.

### 5.4 Süreler (`lib/constants.ts`)
| Sabit | Değer | Açıklama |
|---|---|---|
| `MAX_MARKET_DATA_AGE_S` | 600 | Piyasa verisi en fazla 10 dk eski olabilir |
| `QUOTE_TTL_S` | 90 | Teklif 90 sn geçerli |
| `TX_DEADLINE_S` | 90 | İşlem süresi; her zaman `≤ quoteExpiresAt` |
| `MAX_SLIPPAGE_BPS` | 500 | Kayma üst sınırı |
| `MAX_AMOUNT_IN_USDC6` | 1.000 USDC | Demo için tek işlem üst sınırı |

---

## 6. Akıllı kontrat: TradeVault

### 6.1 Arayüz — `ITradeVault.sol` (KİLİTLİ)

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ITradeVault {
    struct BuyParams {
        bytes32 requestId;        // Aynı niyetin kimliği (tekrar koruması)
        uint256 amountIn;         // USDC, 6 ondalık — kesin harcama
        uint256 maxUsdcPerEthX6;  // 1 ETH için en fazla USDC, 6 ondalık
        uint256 quoteOut;         // Kullanıcıya gösterilen teklif, WETH wei
        uint16  maxSlippageBps;   // 0..500
        uint256 deadline;         // Unix saniye
    }

    // ── Faz 2: Otonom mod ──
    struct AgentPolicy {
        address agent;            // Ajan cüzdanı (backend'in test cüzdanı)
        uint256 maxAmountPerTrade;// USDC 6
        uint256 dailyLimit;       // USDC 6
        uint256 maxUsdcPerEthX6;  // Kullanıcının otonom fiyat sınırı
        uint16  maxSlippageBps;
        uint64  validUntil;       // Yetki bitiş zamanı (Unix saniye)
    }

    event SwapExecuted(
        address indexed user,
        bytes32 indexed requestId,
        uint256 amountIn,
        uint256 amountOut,
        uint256 effectiveMinOut,
        bool autonomous
    );
    event AgentPolicySet(address indexed user, address indexed agent, uint64 validUntil);
    event AgentRevoked(address indexed user);

    error DeadlineExpired();
    error InvalidAmount();
    error InvalidPrice();
    error SlippageTooHigh();
    error RequestAlreadyExecuted();
    error InsufficientOutput(uint256 received, uint256 required);
    error NotAuthorizedAgent();
    error PolicyExpired();
    error PolicyLimitExceeded();

    // ── Manuel mod ──
    function executeBuy(BuyParams calldata p) external returns (uint256 amountOut);

    // ── Faz 2: Otonom mod ──
    function setAgentPolicy(AgentPolicy calldata policy) external;
    function revokeAgent() external;
    function executeBuyFor(address user, BuyParams calldata p) external returns (uint256 amountOut);

    // ── Görünüm ──
    function previewMinOut(BuyParams calldata p)
        external pure returns (uint256 priceFloor, uint256 userApproved, uint256 effective);
    function executed(address user, bytes32 requestId) external view returns (bool);
}
```

> `previewMinOut` frontend'in hesapladığı değerleri kontratla karşılaştırmak için kullanılır. Onay özetindeki minimum çıktı **bu fonksiyonun sonucuyla aynı olmalıdır.**

### 6.2 Yapı

```text
TradeVault
 ├─ inherits: SwapRouter02Adapter (abstract), Ownable2Step, Pausable, ReentrancyGuard
 ├─ immutable: USDC, WETH, POOL_FEE, ROUTER
 ├─ mapping(address => mapping(bytes32 => bool)) executed
 ├─ (Faz 2) mapping(address => AgentPolicy) policies
 ├─ (Faz 2) mapping(address => uint256) spentToday; mapping(address => uint256) spentDay
 ├─ executeBuy(p)        → _execute(msg.sender, p, false)
 ├─ executeBuyFor(u, p)  → politika kontrolleri → _execute(u, p, true)
 └─ pause()/unpause()    → sadece owner
```

### 6.3 `_execute(user, p, autonomous)` adımları

1. `whenNotPaused`, `nonReentrant`
2. `block.timestamp > p.deadline` → `DeadlineExpired`
3. `p.amountIn == 0` veya `p.amountIn > MAX_AMOUNT_IN` → `InvalidAmount`
4. `p.maxUsdcPerEthX6 == 0` veya `p.quoteOut == 0` → `InvalidPrice`
5. `p.maxSlippageBps > 500` → `SlippageTooHigh`
6. `executed[user][p.requestId]` → `RequestAlreadyExecuted`; değilse `true` yap
7. `PriceMath` ile `priceFloor`, `userApproved`, `effective` hesapla (**kontrat kendisi hesaplar**)
8. `wethBefore = WETH.balanceOf(user)`
9. `USDC.safeTransferFrom(user, address(this), p.amountIn)` — **yalnızca `user`'ın fonu**
10. `USDC.forceApprove(ROUTER, p.amountIn)` — sadece bu tutar
11. `_swapExactInput(amountIn, effective, recipient = user)` — **alıcı her zaman `user`**, rota sabit
12. `USDC.forceApprove(ROUTER, 0)` — kalan izni sıfırla
13. `received = WETH.balanceOf(user) - wethBefore`; `received < effective` → `InsufficientOutput`
14. `emit SwapExecuted(...)`, `return received`

Herhangi bir adım başarısız olursa işlemin tamamı geri alınır (revert); event yayınlanmaz.

### 6.4 Router adaptörü

```solidity
abstract contract SwapRouter02Adapter {
    // exactInputSingle: tokenIn=USDC, tokenOut=WETH, fee=POOL_FEE,
    // recipient, amountIn, amountOutMinimum=effectiveMin, sqrtPriceLimitX96=0
    function _swapExactInput(uint256 amountIn, uint256 minOut, address recipient)
        internal returns (uint256 amountOut);
}
```

- SwapRouter02'nin `exactInputSingle` yapısında deadline alanı yoktur; süre kontrolü adım 2'de TradeVault tarafından yapılır.
- Universal Router seçilirse `UniversalRouterAdapter.sol` aynı fonksiyon imzasıyla yazılır (Permit2 izin zinciri içeride kurulur ve sonunda sıfırlanır) ve TradeVault'ın miras aldığı adaptör değiştirilir. **TradeVault'ın geri kalanı değişmez.**
- Router'a dışarıdan çağrı verisi (`calldata`) **hiçbir zaman** geçirilmez.

### 6.5 Deploy
- `DeployTradeVault.s.sol`, adresleri ortam değişkenlerinden okur: `USDC_ADDRESS`, `WETH_ADDRESS`, `SWAP_ROUTER_ADDRESS`, `POOL_FEE`.
- Deploy eden test cüzdanı `owner` olur.
- Deploy sonrası adres SE2 tarafından `deployedContracts.ts` dosyasına otomatik yazılır; ayrıca README'ye eklenir.
- Kontrat, test ağının blok gezgininde doğrulanır (verify), böylece jüri kaynak kodu görebilir.

---

## 7. Backend: veri, teklif, ajanlar, karar motoru

### 7.1 `POST /api/analyze` akışı (`lib/analysis/analyze.ts`)

```text
1. Girdiyi zod ile doğrula (tutar > 0, ≤ MAX, kayma 0..500, chainId doğru)
2. requestId yoksa üret; analysisId her çağrıda yeni
3. Paralel:
   a. marketData.getSnapshot()        → MarketSnapshot | hata
   b. uniswap.getQuote(amountIn)      → Quote | hata
   c. uniswap.getTwap()               → PoolTwap | hata   (yerel mock zincirde yok; kontrol atlanır)
4. Ajanları çalıştır (her biri saf fonksiyon, hata atmaz, gerekirse ABSTAIN döner):
   market(snapshot) · risk(snapshot, riskProfile) · cost(quote, conditions, now, twap)
5. dataIssues = veri ve teklif kontrollerinden çıkan gerekçe kodları
   (MARKET_DATA_UNAVAILABLE, STALE_MARKET_DATA, QUOTE_UNAVAILABLE, STALE_QUOTE, INVALID_DATA)
   engine.decide(agents, { mode, dataIssues })
6. PROPOSED ise: buyParams + minOuts hesapla (lib/pricing/math.ts)
7. Açıklama: şablon metin üret; LLM açıksa 5 sn zaman aşımıyla dene, başarısızsa şablonda kal
8. AnalysisResult döndür
```

**Hata davranışı:** Veri veya teklif alınamazsa API yine `200` döner, sonuç `NO_TRADE` olur ve ilgili `reasonCode` eklenir. Sadece geçersiz girdide `400` döner.

### 7.2 Piyasa verisi adaptörü

```ts
export interface MarketDataProvider {
  getSnapshot(): Promise<MarketSnapshot>;   // hata atabilir; analyze yakalar
}
```
- `coingecko.ts`: `GET /api/v3/coins/markets?vs_currency=usd&ids=ethereum` → `current_price`, `high_24h`, `low_24h`, `price_change_percentage_24h`, `last_updated`.
- Ondalıklı değerler string üzerinden `X8` bigint'e çevrilir.
- `observedAt` = `last_updated`. `now - observedAt > MAX_MARKET_DATA_AGE_S` ise veri **eski** sayılır.
- Sonuç 30 sn önbelleğe alınır (ücretsiz API limitine takılmamak için).

### 7.3 Uniswap teklif adaptörü
- `quote.ts`: viem `readContract` / `simulateContract` ile `QuoterV2.quoteExactInputSingle({ tokenIn: USDC, tokenOut: WETH, amountIn, fee: POOL_FEE, sqrtPriceLimitX96: 0 })`.
- `quoteExpiresAt = now + QUOTE_TTL_S`.
- `config.ts`: ağ bazında `{ chainId, rpcUrl, usdc, weth, poolFee, quoterV2, swapRouter02 }`. **Adresler sadece Uniswap'ın resmi deployment sayfasından** alınır; yapay zekâya uydurtulmaz.

### 7.4 Ajanlar (`lib/agents/*.ts`)

Her ajan **saf fonksiyondur**: aynı girdiye her zaman aynı çıktıyı verir, ağ çağrısı yapmaz, hata atmaz.

| Ajan | Girdi | Hesap | Oy |
|---|---|---|---|
| **market** | `MarketSnapshot` | `change24hBps` | `-500 ≤ x ≤ 500` → `YES`; dışında → `NO`; veri yok/eski → `ABSTAIN` |
| **risk** | `MarketSnapshot`, `riskProfile` | `range24hBps = ceil((high - low) * 10000 / low)` | `≤ limit` → `YES`; `> limit` → `NO`; `low ≤ 0` veya `high < low` veya eski veri → `NO` (`INVALID_DATA` / `STALE_MARKET_DATA`) |
| **cost** | `Quote`, `UserConditions`, `now`, `PoolTwap` | `quotedUsdcPerEthX6`, `priceFloor`, `userApproved`, `twapPremiumBps` | Teklif geçerli **ve** `quotedUsdcPerEthX6 ≤ maxUsdcPerEthX6` **ve** `quoteOut ≥ priceFloor` **ve** teklif, havuzun 30 dk ortalamasının en fazla `MAX_TWAP_PREMIUM_BPS` (200) üstünde → `YES`; aksi → `NO`; teklif yok/eski → `NO`; ortalama okunamadı/geçersiz/eski → `NO` |

Risk limitleri: `low = 500`, `medium = 1000`, `high = 2000` BPS.

**Ortalama fiyat koruması (TWAP), 5 Ara 2026:** `lib/uniswap/twap.ts`, teklif ve takasla **aynı** havuzun (USDC/WETH, fee 500) zincir üstü oracle'ını okur: `IUniswapV3Pool.observe([1800, 0])`. Havuz adresi resmi factory'den `getPool` ile bulunur. Ortalama tick, `OracleLibrary.consult` gibi aşağı yuvarlanır ve `1.0001^tick` ile USDC/ETH fiyatına çevrilir. Amaç: havuz fiyatı kısa süreliğine yukarı itilmişse (ince likidite, manipülasyon) kullanıcının fiyat sınırının altında kalsa bile teklif onaylanmasın. Kontrol tek yönlüdür: alıcı için ortalamanın **altındaki** teklif sorun değildir. Ortalama okunamazsa Cost `NO` der (kontrol edilmemiş teklif önerilmez). Yerel mock zincirde havuz olmadığı için sağlayıcı verilmez ve kontrol atlanır; hiçbir ortalama simüle edilmez. Bu kontrol sunucu tarafındadır; zincirdeki son savunma hâlâ TradeVault'un `effectiveMinOut` kuralıdır.

> **Veri geçerliliği tek yerde:** `analyze.ts` veri ve teklif kontrollerinin sonucunu `dataIssues` olarak toplar; kararı yalnızca `engine.decide` verir. Ajan oyları olumlu olsa bile `dataIssues` doluysa sonuç `NO_TRADE` olur.

> Not: Risk ve Cost, veri sorunu olduğunda `ABSTAIN` değil `NO` döner. Kural gereği ikisinin `ABSTAIN`'i de veto sayıldığı için sonuç değişmez, ama gerekçe daha açık olur.

### 7.5 Karar motoru (`lib/decision/engine.ts`)

```ts
export function decide(
  agents: AgentResult[],
  opts: { mode: Mode; dataIssues: ReasonCode[] }
): DecisionResult {
  // 0. opts.dataIssues boş değilse → reasonCodes += dataIssues
  //    (Veri/teklif geçerliliği SADECE burada karara bağlanır; oylar olumlu olsa bile NO_TRADE)
  // 1. Tam olarak 3 ajan ve her isimden bir tane olmalı
  //    → değilse NO_TRADE + MISSING_AGENT / DUPLICATE_AGENT
  // 2. risk.vote !== "YES"  → reasonCodes += RISK_VETO
  // 3. cost.vote !== "YES"  → reasonCodes += COST_VETO
  // 4. mode === "autonomous" && market.vote !== "YES" → reasonCodes += MARKET_REQUIRED
  // 5. reasonCodes boş değilse → NO_TRADE (tüm gerekçeler birlikte)
  // 6. Aksi halde PROPOSED;
  //    marketWarning = (mode === "manual" && market.vote !== "YES")
}
```

**Kabul testleri (zorunlu):**

| Market | Risk | Cost | Mod | Sonuç |
|---|---|---|---|---|
| YES | YES | YES | manuel | `PROPOSED`, uyarı yok |
| NO | YES | YES | manuel | `PROPOSED`, `marketWarning: true` |
| ABSTAIN | YES | YES | manuel | `PROPOSED`, `marketWarning: true` |
| YES | ABSTAIN | YES | manuel | `NO_TRADE` · `RISK_VETO` |
| YES | YES | NO | manuel | `NO_TRADE` · `COST_VETO` |
| YES | NO | NO | manuel | `NO_TRADE` · `RISK_VETO` + `COST_VETO` |
| NO | YES | YES | otonom | `NO_TRADE` · `MARKET_REQUIRED` |
| YES | YES | YES | otonom | `PROPOSED` |
| YES | YES | YES | manuel + `dataIssues: [STALE_QUOTE]` | `NO_TRADE` · `STALE_QUOTE` |
| YES | YES | YES | manuel + `dataIssues: [MARKET_DATA_UNAVAILABLE]` | `NO_TRADE` · `MARKET_DATA_UNAVAILABLE` |

Ayrıca 27 kombinasyonun tamamı döngüyle test edilir: manuel modda 3 `PROPOSED`, 24 `NO_TRADE`.

### 7.6 Açıklama katmanı
- `templates.ts`: Her `reasonCode` ve ajan için Türkçe/İngilizce sabit cümle. **Varsayılan budur.**
- `llm.ts`: Claude'a yalnızca `reasonFacts` ve karar gönderilir; "Kararı değiştirme, sadece açıkla" talimatı verilir. 5 sn zaman aşımı. Hata, boş cevap veya anahtar yoksa şablon kullanılır.
- LLM çıktısı hiçbir sayısal alanı veya kararı **etkilemez**.

---

## 8. Frontend: ekranlar ve durumlar

### 8.1 Manuel ekran (`app/page.tsx`)

```text
┌ ConditionsForm ──────────────────────────────┐
│ Tutar (USDC) · Maks. fiyat · Risk · Kayma %   │  [Analiz et]
└───────────────────────────────────────────────┘
┌ AgentCard ×3 ─────┐ ┌ PricePanel ─────────────┐
│ Oy · metrik ·     │ │ Piyasa fiyatı           │
│ gerekçe           │ │ Teklif edilen alış fiyatı│
└───────────────────┘ └─────────────────────────┘
┌ DecisionPanel ── PROPOSED / NO_TRADE + gerekçeler ┐
│ MarketWarning (varsa) [✓ Uyarıyı okudum]          │
└───────────────────────────────────────────────────┘
┌ ApprovalSummary ── imzalanacak değerler birebir ──┐
│ Tutar · Maks. fiyat · Teklif · Min. WETH · Süre · Ağ │
│ [USDC izni ver]  →  [İşlemi imzala]                 │
└───────────────────────────────────────────────────┘
┌ TxStatus · DecisionReceipt ───────────────────────┐
```

### 8.2 Durum makinesi (`useTradeFlow.ts`)

```text
IDLE → ANALYZING → NO_TRADE                        (son)
                 → PROPOSED
PROPOSED → (marketWarning varsa onay beklenir)
         → APPROVAL_REQUIRED → (approve receipt) → REVALIDATING
         → REVALIDATING (izin yeterliyse doğrudan)
REVALIDATING → (eski ise) ANALYZING
             → AWAITING_SIGNATURE
AWAITING_SIGNATURE → USER_REJECTED
                   → SUBMITTED → CONFIRMED | CONTRACT_REVERTED
Herhangi bir adımda validUntil geçerse → QUOTE_EXPIRED → ANALYZING
```

**REVALIDATING** adımında kontrol edilenler: bağlı hesap, `chainId`, `validUntilUnixSeconds`, piyasa verisi tazeliği. Biri bozuksa analiz `requestId` korunarak yeniden yapılır. Yeni analizde Market uyarısı varsa kullanıcı **yeniden** onaylar.

### 8.3 İmza öncesi zorunlu kontroller (`useExecuteBuy.ts`)
1. `previewMinOut(buyParams)` kontrattan okunur; `ApprovalSummary`'deki minimum çıktıyla aynı değilse **imza düğmesi kapalı.**
2. `simulateContract(executeBuy)` çalıştırılır; başarısızsa "Simülasyonda reddedildi: <sebep>" gösterilir ve işlem gönderilmez.
3. `ApprovalSummary`'de gösterilen değerler doğrudan `buyParams` nesnesinden okunur; ekranda ayrı hesap yapılmaz.

### 8.4 Hata mesajları
Kontrat `error` adları kullanıcıya Türkçe çevrilerek gösterilir. Örneğin `InsufficientOutput` → "Gerçekleşen WETH miktarı minimumun altında kaldı, işlem iptal edildi."

---

## 9. Manuel akış (uçtan uca)

```text
Kullanıcı          Frontend                 /api/analyze          Zincir (TradeVault, Uniswap)
   │ koşulları gir    │                          │                       │
   │─────────────────►│ POST analyze ───────────►│ veri + teklif ───────►│ QuoterV2
   │                  │◄──────── AnalysisResult ─│                       │
   │◄── kartlar, karar│                          │                       │
   │ (uyarı onayı)    │                          │                       │
   │                  │ allowance oku ──────────────────────────────────►│ USDC
   │ approve imzala   │ USDC.approve(Vault, amountIn) ──────────────────►│
   │                  │ REVALIDATING (gerekirse yeniden analyze)          │
   │                  │ previewMinOut + simulate ───────────────────────►│ TradeVault
   │ executeBuy imzala│ executeBuy(buyParams) ──────────────────────────►│ TradeVault → SwapRouter02
   │                  │◄──────────────────────────── receipt + SwapExecuted
   │◄── makbuz + link │                          │                       │
```

---

## 10. Otonom mod (Faz 2)

> **Başlama şartı:** 5 Aralık 20:00'de manuel akış uçtan uca çalışıyor ve kritik testler geçiyor olmalı. Değilse bu bölüm uygulanmaz ve videoda gösterilmez.

### 10.1 Nasıl çalışır?

```text
1. Kullanıcı /autonomous ekranında politika belirler:
   ajan adresi (backend'in ajan cüzdanı), işlem başı en fazla tutar, günlük limit,
   maks. alış fiyatı, maks. kayma, yetki süresi (ör. 24 saat)
2. Kullanıcı iki işlem imzalar:
   a. USDC.approve(TradeVault, toplam otonom bütçe)
   b. TradeVault.setAgentPolicy(policy)
3. Otonom çalıştırıcı (yarn runner) her POLL_INTERVAL_S saniyede bir:
   a. Zincirden politikayı okur; iptal edilmiş/süresi geçmişse durur
   b. analyze(..., mode: "autonomous") çalıştırır  → Market YES de zorunlu
   c. PROPOSED değilse günlüğe NO_TRADE yazar
   d. PROPOSED ve bekleme süresi (cooldown) dolmuşsa:
      simulateContract(executeBuyFor) → başarılıysa ajan cüzdanıyla gönderir
   e. Sonucu .data/autonomous-log.json dosyasına yazar
4. Kullanıcı istediği an revokeAgent() ile yetkiyi iptal eder
```

### 10.2 Kontratta otonom kontroller (`executeBuyFor`)
| Kontrol | Hata |
|---|---|
| `msg.sender == policies[user].agent` | `NotAuthorizedAgent` |
| `block.timestamp ≤ validUntil` | `PolicyExpired` |
| `p.amountIn ≤ maxAmountPerTrade` | `PolicyLimitExceeded` |
| Bugünkü harcama + `p.amountIn ≤ dailyLimit` (gün = `block.timestamp / 1 days`) | `PolicyLimitExceeded` |
| `p.maxUsdcPerEthX6 ≤ policy.maxUsdcPerEthX6` | `PolicyLimitExceeded` |
| `p.maxSlippageBps ≤ policy.maxSlippageBps` | `PolicyLimitExceeded` |
| Ardından manuel moddaki tüm kontroller (`_execute`) | — |

Fon her zaman `user`'dan çekilir, WETH her zaman `user`'a gider. Ajan cüzdanı hiçbir zaman token tutmaz.

### 10.3 Otonom çalıştırıcı
- Dosyalar: `scripts/autonomous-runner.ts` (giriş noktası), `lib/autonomous/runner-core.ts` (mantık), `lib/autonomous/log-store.ts` (günlük).
- Çalıştırma: `yarn runner` (tsx). **Yerelde** çalışır; Vercel'de çalışmaz.
- Ajan cüzdanı: `AGENT_PRIVATE_KEY` (sadece sunucu tarafı `.env`, test cüzdanı). Bu cüzdanda sadece gas için test ETH bulunur.
- Ayarlar: `POLL_INTERVAL_S = 60`, `COOLDOWN_S = 600`, `MAX_TRADES_PER_RUN = 3` (demo güvenliği).
- `GET /api/autonomous/log`: Günlüğü okur. `ActivityLog` bileşeni bunu 5 sn'de bir yeniler.

### 10.4 Otonom ekran (`app/autonomous/page.tsx`)
- `PolicyForm`: politika alanları + iki imza düğmesi (approve, setAgentPolicy)
- `RunnerStatus`: politika aktif mi, kalan süre, bugünkü harcama/limit
- `ActivityLog`: her analiz turu (zaman, 3 oy, karar, varsa işlem linki)
- **İptal düğmesi:** `revokeAgent()`, her zaman görünür

### 10.5 Demo için
- Gerçek piyasa koşulları demo anında `PROPOSED` üretmeyebilir. Bu durumda politika gevşek tutulur (yüksek risk profili, makul maks. fiyat). Demo için koşullar ayarlandıysa videoda **açıkça belirtilir.**

---

## 11. Ortam değişkenleri ve gizli bilgiler

### `packages/nextjs/.env.example`
```bash
# Ağ (3 Ara kararından sonra doldurulur)
NEXT_PUBLIC_CHAIN_ID=
RPC_URL=

# Uniswap ve tokenlar (resmi deployment sayfasından)
USDC_ADDRESS=
WETH_ADDRESS=
POOL_FEE=
QUOTER_V2_ADDRESS=
SWAP_ROUTER_ADDRESS=

# Piyasa verisi
MARKET_DATA_PROVIDER=coingecko
COINGECKO_API_KEY=            # opsiyonel

# LLM (opsiyonel)
LLM_ENABLED=false
ANTHROPIC_API_KEY=
LLM_MODEL=claude-haiku-5-5

# Faz 2: Otonom mod (SADECE TEST CÜZDANI)
AGENT_PRIVATE_KEY=
POLL_INTERVAL_S=60
COOLDOWN_S=600

# Geliştirme
USE_MOCKS=false               # true: piyasa ve teklif sahte veriden gelir
```

### `packages/foundry/.env.example`
```bash
RPC_URL=
DEPLOYER_PRIVATE_KEY=         # SADECE TEST CÜZDANI
USDC_ADDRESS=
WETH_ADDRESS=
SWAP_ROUTER_ADDRESS=
POOL_FEE=
ETHERSCAN_API_KEY=            # kontrat doğrulama için
```

**Kurallar:**
- `.env*` dosyaları (`.env.example` hariç) `.gitignore` içindedir.
- `NEXT_PUBLIC_` ile başlayan değişkenler tarayıcıya gider; **anahtar asla `NEXT_PUBLIC_` olmaz.**
- Private key ve API anahtarları yapay zekâ araçlarına yapıştırılmaz.
- `lib/env.ts` uygulama açılırken tüm değişkenleri zod ile doğrular; eksikse açık bir hata verir.

---

## 12. Test stratejisi

| Katman | Araç | Zorunlu testler |
|---|---|---|
| Fiyat matematiği | Foundry + Vitest | Ortak vektörlerin tamamı, iki tarafta aynı sonuç |
| TradeVault (manuel) | Foundry + MockSwapRouter | Başarılı takas · çıktı tam `effectiveMin` → kabul · `effectiveMin - 1` → `InsufficientOutput` · süre geçmiş · aynı `requestId` ikinci kez · başka kullanıcının fonu kullanılamaz · WETH her zaman `msg.sender`'a · pause açıkken red · router izni işlem sonunda 0 · kontratta token kalmaz |
| TradeVault (gerçek Uniswap) | Foundry fork testi | Test ağı fork'unda gerçek SwapRouter02 ile başarılı takas |
| TradeVault (otonom, Faz 2) | Foundry | Yetkisiz ajan · süresi geçmiş politika · işlem başı ve günlük limit · iptal sonrası red · politikadan gevşek fiyat/kayma |
| Ajanlar | Vitest | Her eşik için altı / tam sınır / üstü · geçersiz veri · eski veri |
| Karar motoru | Vitest | Bölüm 7.5 tablosu + 27 kombinasyon döngüsü (manuel ve otonom) |
| Analiz | Vitest + mock adaptörler | Veri yok → `NO_TRADE` · teklif yok → `NO_TRADE` · LLM hata → şablon metin, karar aynı |
| Uçtan uca | Elle, test ağında | Bölüm 9 akışı; işlem linki kaydedilir |

**Demo kanıtları:**
1. Doğrudan Uniswap test takası işlem linki (ilk gece)
2. TradeVault üzerinden gerçek takas işlem linki
3. Cost vetosunda işlem gönderilmediğini gösteren ekran
4. `InsufficientOutput` revert'ünü gösteren Foundry test çıktısı (videoda "test" olarak etiketlenir)

---

## 13. Fazlar ve bağımlılıklar

| Faz | Zaman | İçerik | Bağımlılık |
|---|---|---|---|
| **F0 · Kurulum** | 3 Ara 20:00–21:00 | SE2 kurulumu, `ITradeVault.sol`, `lib/types.ts`, `constants.ts`, `.env.example`, CLAUDE.md, boş FEEDBACK.md | — |
| **F1 · Paralel geliştirme** | 3 Ara 21:00 – 4 Ara | Uniswap config + quote + doğrudan takas · PriceMath + TradeVault + mock testleri · ajanlar + karar motoru · arayüz bileşenleri (mock veriyle) | F0 |
| **F2 · Gerçek bağlantılar** | 4 Ara | TradeVault deploy · fork testi · gerçek piyasa verisi · `/api/analyze` gerçek veriyle · TradeVault üzerinden gerçek takas | F1 |
| **F3 · Entegrasyon** | 5 Ara | Arayüz ↔ API ↔ kontrat · durum makinesi · REVALIDATING · makbuz | F2 |
| **🔴 Kesme noktası** | 5 Ara 20:00 | Manuel akış uçtan uca çalışıyor mu? | F3 |
| **F4 · Otonom mod** | 5 Ara gece – 6 Ara 08:00 | Politika fonksiyonları + testler · yeniden deploy · runner · otonom ekran | Kesme noktası "evet" |
| **F5 · Teslim** | 6 Ara | README (kod satırı linkleri), FEEDBACK.md, video, form | F3 (+F4) |

**Paralel çalışma için:** F1'de her iş `USE_MOCKS=true` ve `MockSwapRouter` ile başlar, kimse diğerini beklemez. Gerçek bağlantılar F2'de takılır.

---

## 14. Açık kararlar ve varsayılanlar

| Karar | Varsayılan (değişmezse) | Ne zaman | Değişirse etkilenen dosyalar |
|---|---|---|---|
| Test ağı | Uniswap v3'ün resmi olarak deploy edildiği ve likit USDC/WETH havuzu bulunan ağ (adaylar: Sepolia, Base Sepolia, Unichain Sepolia; resmi listeden doğrulanacak) | 3 Ara 18:00–20:00 | `.env`, `lib/uniswap/config.ts`, SE2 ağ ayarı |
| Router | SwapRouter02 `exactInputSingle` | 3 Ara 18:00–20:00 | Sadece `adapters/` ve TradeVault'ın miras satırı |
| Piyasa verisi | CoinGecko `/coins/markets` | 3 Ara | Sadece `lib/market-data/` |
| Havuz ücreti (fee tier) | Seçilen ağda en likit USDC/WETH havuzu | Test ağı ile birlikte | `.env` |
| LLM | Kapalı başlanır, şablon metin | F3 sonrası | Sadece `lib/explain/llm.ts` |
| Yayınlama | Yerel demo; Vercel opsiyonel | 6 Ara | — |

---

## 15. Değişmez kurallar

1. Oy, veto ve nihai kararı **LLM vermez**; `lib/decision/engine.ts` verir.
2. **Risk `YES` ve Cost `YES` olmadan** işlem önerilmez. Otonom modda Market `YES` de zorunludur.
3. Şüphede **`NO_TRADE`**. Eksik, eski veya geçersiz veri hiçbir zaman işlem önerisine dönüşmez.
4. Token miktarı ve fiyat hesabı **`bigint`** ile yapılır; Solidity ve TS formülleri birebir aynıdır.
5. TradeVault minimum çıktıyı **kendisi** hesaplar; fon sadece imzalayandan (veya otonom modda politikayı veren kullanıcıdan) çekilir; WETH sadece o kullanıcıya gider.
6. Router'a **dışarıdan calldata** geçirilmez; token çifti ve rota sabittir.
7. Onay özetinde gösterilen değerler, **imzalanan parametrelerle birebir aynıdır.**
8. Kontrat ve Uniswap **adresleri uydurulmaz**; sadece resmi kaynaktan alınır.
9. **Private key ve API anahtarları** repoya ve yapay zekâ araçlarına konmaz; sadece test cüzdanları kullanılır.
10. Mock sonuç **gerçek işlem gibi gösterilmez.** Çalışmayan özellik README'de ve videoda çalışıyormuş gibi sunulmaz.
11. **KİLİTLİ** dosyalar (`ITradeVault.sol`, `lib/types.ts`) ekip onayı olmadan değiştirilmez.
