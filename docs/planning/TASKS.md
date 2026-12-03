# AgentTrust — Görev Dağılımı (v2: dengeli ve az beklemeli)

> **Bağlı belgeler:** `AgentTrust_Ana_Mimari.md` (dosya yapısı, tipler, kontrat arayüzü), `AgentTrust_Proje_Kapsami_Guncel.md` (ürün kuralları), `AgentTrust_Gun_Gun_Plan.md` (zaman planı).
>
> **v2'de değişenler:**
> - **Zor işler dört kişiye yayıldı.** Herkesin 2–3 zor görevi var; kimse tüm zor kısımları tek başına almıyor.
> - **Bekleme en aza indirildi.** Herkes 20:00–20:30 arasında işe başlıyor. Her bağımlılık için "beklemeden başlama yolu" yazıldı. Herkes kendi bilgisayarında yerel test zinciri (local chain) ve sahte (mock) verilerle çalışabiliyor.
> - **Testler parça biter bitmez yapılıyor.**

---

## 1. Ekip ve iş yükü dengesi

| Kişi | Zor görevleri | Orta görevleri | Kolay görevleri |
|---|---|---|---|
| **Emircan** | `/api/analyze` (T14) · Otonom çalıştırıcı (T26) | Repo kurulumu, ortak tipler, karar motoru, piyasa verisi, fiyat matematiği (TS), yeniden kontrol | Analiz hook'u, son regresyon |
| **Çeçen** | Uniswap doğrudan takas (T04) · Deploy + fork + kasa üzerinden gerçek takas (T13) · Arayüz ↔ kontrat bağlantısı (T21) | Teklif adaptörü | Otonom günlük ekranı, FEEDBACK.md + Uniswap formu |
| **Cuma** | TradeVault (T08) · Kontrat hook'ları (T15) · Otonom kontrat fonksiyonları (T25) | Kontrat arayüzü, PriceMath + test vektörleri, kontrat son testleri | README kontrat bölümü |
| **Yılmaz** | İşlem durum makinesi (T19) · Otonom politika ekranı (T27) · **İngilizce demo videosu (T33)** | Ajanlar, arayüz bileşenleri | ETHGlobal sayfası, README, jüri sunumu |

> **Zor görev** = birden fazla sistemi birbirine bağlayan veya zincir üzerinde gerçek işlem gerektiren iş.
> Ajanları bilerek Yılmaz'a verdik: Ajanlar net kuralları olan saf fonksiyonlar, böylece Yılmaz yalnızca arayüzde kalmıyor. Kontrat hook'larını da kontratı en iyi bilen Cuma'ya verdik.

---

## 2. Bekleme nasıl azaltılıyor?

1. **Kilitli dosyalar önceden hazır.** `ITradeVault.sol` ve `lib/types.ts` metinleri hazırlık sırasında (P1, P3) yazılıp gruba atılır. 20:00'de repoya yapıştırılır ve **20:30'da** herkesin elinde olur.
2. **Çeçen repoyu beklemez.** Uniswap doğrudan takası (T04) `cast` komutlarıyla yapılır; 20:00'de başlar.
3. **Yerel test zinciri.** Cuma ilk iş olarak `DeployLocal.s.sol` yazar (T08 adım 1, ≈ 22:30). Bu script MockUSDC, MockWETH, MockSwapRouter ve TradeVault'ı yerel zincire kurar. Sonrasında herkes `yarn chain` + `yarn deploy` ile **test ağını beklemeden** kontratla çalışabilir.
4. **Sahte veriler.** Arayüz `analysis-fixtures.ts` ile, backend `USE_MOCKS=true` ile çalışır. Gerçek bağlantılar 4 Aralık öğleden sonra takılır.
5. **Test vektörleri önce.** Cuma'nın ilk 30 dakikadaki işi vektör dosyasıdır (≈ 21:00), Emircan bunu beklemeden TS tarafına başlar.
6. **Bağımlı iş bitmediyse:** Mock ile başla, gerçek parça gelince bir satır değiştirip bağla.

---

## 3. Çalışma kuralları

### 3.1 Her görevin yapısı
- **Kim / Kontrol eden:** Görevi yapan ve bittikten sonra kontrol eden kişi.
- **Bekler mi?:** Hangi göreve bağlı olduğu ve beklemeden nasıl başlanacağı.
- **Dosyalar:** Görevde dokunulacak dosyalar. **Başka dosyaya dokunulmaz.**
- **Yapılacaklar:** Net adımlar.
- **Hemen test:** Görev biter bitmez yapılacak test. Test geçmeden görev bitmiş sayılmaz.
- **Kanıt:** Gruba atılacak çıktı (test sonucu, ekran görüntüsü, işlem linki).
- **Commit:** Hangi adımlarda commit atılacağı.

### 3.2 Git akışı
- Her görev için kısa ömürlü bir dal açılır: `t08-tradevault`, `t10-ui-analysis` gibi.
- Görev bitince Pull Request açılır. **Kontrol eden kişi en geç 1 saat içinde** bakar ve `main`'e birleştirir.
- Commit mesajı: `tür(alan): kısa açıklama`. Örnek: `feat(contract): add PriceMath library`, `test(agents): add risk threshold tests`
- **Her çalışan adımda commit.** Herkes günde **en az 4 commit** atar.
- `main` her zaman çalışır. Testi geçmeyen kod birleştirilmez.

### 3.3 Hemen test kuralı
- Parça biter bitmez onu yazan kişi testini çalıştırır: kontrat için `forge test`, backend için `yarn vitest`, arayüz için ekran görüntüsü.
- Kontrol eden kişi birleştirmeden önce testi kendi bilgisayarında bir kez daha çalıştırır.

### 3.4 İletişim
- Toplantılar 09:00, 15:00 ve 21:00'de (15 dakika).
- **1 saatten fazla takılan** hemen gruba yazar.
- Bitiş mesajı biçimi: `T08 bitti ✅ + kanıt`.

---

## 4. Hazırlık — 3 Aralık, 20:00'den önce (kod yazılmaz, metin hazırlanır)

| Kod | Görev | Kim | Kanıt |
|---|---|---|---|
| P1 | `lib/types.ts` ve `lib/constants.ts` **metinlerinin** mimariden çıkarılıp gruba atılması · kısa `CLAUDE.md` metni · promptlar | **Emircan** | Metinler grupta |
| P2 | Test ağı adayları; Uniswap resmi listesinden QuoterV2, SwapRouter02, USDC, WETH adresleri ve USDC/WETH havuzu; test USDC kaynağı; `cast` takas komutlarının hazırlanması | **Çeçen** | Adres tablosu ve komut listesi grupta |
| P3 | `ITradeVault.sol` **metninin** hazırlanması · ilk 10 test vektörünün hesaplanması (tablo olarak) · Foundry kurulumu | **Cuma** | Metin ve vektör tablosu grupta |
| P4 | ETHGlobal başvuru/stake kontrolü · test cüzdanları (4 kişi + ajan + demo) · faucet'ten test ETH · ajan kurallarının (mimari 7.4) okunması · İngilizce video taslak planı | **Yılmaz** | Herkesin cüzdanında test ETH var |
| P5 | Node 20+, Yarn, Git, Foundry, MetaMask kurulu | **Herkes** | "Hazırım" mesajı |
| P6 | **17:00 Uniswap oturumu:** not al, soruları sor | **Çeçen + Cuma** | Notlar grupta |
| P7 | **18:00–20:00 kararlar:** test ağı, router, havuz ücreti, piyasa veri sağlayıcısı | **Herkes** (son söz Uniswap için Çeçen) | Kararlar grupta |

---

## 5. GÜN 1 — 3 Aralık 20:00 → 4 Aralık 23:59

**Gün hedefi (4 Ara 22:00):** **Gerçek TradeVault işlem linki + gerçek veriyle çalışan analiz API'si + örnek veriyle çalışan arayüz.** Arayüzün API'ye ve kontrata tam bağlanması 5 Aralık işidir.

### 20:00 – 20:30 · Başlangıç (herkes aynı anda başlıyor)

| Kişi | 20:00'de ne yapıyor? |
|---|---|
| Emircan | T01 repo kurulumu |
| Çeçen | **T04 doğrudan Uniswap takası** (repoya ihtiyacı yok) |
| Cuma | Foundry'de vektör dosyasının JSON'a dökülmesi (repo gelince commit) |
| Yılmaz | Ajan fonksiyonlarının iskeleti (tipler gelince repoya taşınır) |

---

### T01 · Repo kurulumu
- **Kim:** Emircan · **Kontrol eden:** Yılmaz · **Zaman:** 20:00–20:30 · **Bekler mi?:** Hayır
- **Dosyalar:** Repo kökü, `docs/`, `CLAUDE.md`, `FEEDBACK.md`, `.gitignore`, `packages/*/.env.example`
- **Yapılacaklar:**
  1. GitHub'da **public** `agenttrust` reposu açılır, herkes eklenir.
  2. Scaffold-ETH 2 (Foundry sürümü) kurulur; örnek kontrat ve sayfalar silinir.
  3. `docs/SCOPE.md`, `docs/ARCHITECTURE.md`, `CLAUDE.md`, boş `FEEDBACK.md` eklenir.
  4. `.gitignore`'a `.env`, `.env.local`, `.data/`, `broadcast/`, `cache/` eklenir; iki `.env.example` eklenir.
- **Hemen test:** `yarn install`, `yarn compile` ve `yarn start` çalışıyor; diğer 3 kişi repoyu indirip aynı komutları çalıştırıyor.
- **Kanıt:** Herkes "çalıştı" yazdı.
- **Commit:** (1) SE2 kurulumu, (2) örneklerin silinmesi, (3) docs ve kurallar

### T02 · Kontrat arayüzü (KİLİTLİ)
- **Kim:** Cuma · **Kontrol eden:** Çeçen · **Zaman:** 20:30–21:00 · **Bekler mi?:** T01 (30 dk); metin P3'te hazır
- **Dosyalar:** `contracts/interfaces/ITradeVault.sol`, `contracts/interfaces/ISwapRouter02.sol`
- **Yapılacaklar:** P3'teki metin yapıştırılır; `ISwapRouter02` resmi Uniswap kaynağından alınır (sadece `exactInputSingle`).
- **Hemen test:** `forge build` hatasız.
- **Commit:** (1) arayüzler

### T03 · Ortak TypeScript tipleri (KİLİTLİ)
- **Kim:** Emircan · **Kontrol eden:** Yılmaz · **Zaman:** 20:30–21:15 · **Bekler mi?:** T01; metin P1'de hazır
- **Dosyalar:** `lib/types.ts`, `lib/constants.ts`, `lib/time.ts`, `lib/ids.ts`, `lib/env.ts`
- **Yapılacaklar:** Mimarinin 4. ve 5.4 bölümleri birebir yazılır. `ids.ts`, `requestId` (bytes32) ve `analysisId` üretir; `env.ts` zod ile doğrulama yapar.
- **Hemen test:** Tip kontrolü hatasız; `time.ts` ve `ids.ts` için Vitest testleri.
- **Commit:** (1) types + constants, (2) time + ids + testler, (3) env

### T04 · Uniswap doğrudan takas kanıtı ⚠️ GECENİN EN KRİTİK İŞİ
- **Kim:** Çeçen · **Kontrol eden:** Cuma · **Zaman:** 20:00 → **4 Ara 08:00'e kadar** · **Bekler mi?:** Hayır
- **Dosyalar:** `lib/uniswap/config.ts`, `docs/UNISWAP_NOTES.md`, `FEEDBACK.md`
- **İlk teslim (gruba tek mesaj):** (1) Tek satırlık doğrulanmış **ağ + rota** bilgisi (ör. "Sepolia · Uniswap v3 · USDC/WETH · fee 3000"), (2) **aynı rotadan** alınan teklif, (3) doğrudan takasın işlem linki. Teklif ve takas aynı rotadan yapılmak zorundadır; rota v4 havuzuna geçerse teklif de v4 Quoter'dan alınır. Ardından Cuma ile birlikte TradeVault üzerinden **ayrı** bir takas alınır (T13).
- **Yapılacaklar:**
  1. P2'deki adresler `config.ts`'e yazılır (yalnızca resmi kaynaktan).
  2. Test cüzdanına test USDC alınır.
  3. `cast call` ile QuoterV2'den teklif alınır (ör. 10 USDC → WETH).
  4. `cast send` ile SwapRouter02'ye approve verilir ve `exactInputSingle` ile doğrudan takas yapılır.
  5. Komutlar anahtar olmadan `UNISWAP_NOTES.md`'ye yazılır; her sorun `FEEDBACK.md`'ye not edilir.
- **Hemen test:** Takastan sonra WETH bakiyesinin arttığı `cast call` ile gösterilir.
- **Kanıt:** **Teklif çıktısı ve takasın işlem linki.**
- **Commit:** (1) config, (2) teklif notları, (3) takas notları + FEEDBACK
- **🔴 4 Ara 08:00'de takas yoksa:** Yedek plana geçilir (başka ağ veya rota, olmazsa kendi havuzumuz). Karar Çeçen ve ekibindir.

### T05 · Test vektörleri + PriceMath.sol
- **Kim:** Cuma · **Kontrol eden:** Emircan · **Zaman:** 21:00–22:30 · **Bekler mi?:** T02
- **Dosyalar:** `packages/shared/vectors/price-math.json`, `contracts/libraries/PriceMath.sol`, `test/PriceMath.t.sol`
- **Yapılacaklar:**
  1. **İlk iş:** Vektör dosyası (≈ 21:00) commit edilir ve gruba haber verilir; Emircan T07'de bunu kullanır.
  2. `ceilDiv`, `priceFloorMinOut`, `userApprovedMinOut`, `effectiveMinOut`, `quotedUsdcPerEthX6` yazılır.
  3. Test, JSON dosyasını `vm.readFile` ile okur.
- **Hemen test:** `forge test --match-contract PriceMath`
- **Commit:** (1) vektörler, (2) PriceMath, (3) testler

### T06 · Ajanlar
- **Kim:** Yılmaz · **Kontrol eden:** Emircan · **Zaman:** 20:30–01:00 · **Bekler mi?:** T03 (≈ 21:15). Öncesinde mimari 7.4'e göre iskelet yazılır
- **Dosyalar:** `lib/agents/market.ts`, `lib/agents/risk.ts`, `lib/agents/cost.ts`, `__tests__/agents.test.ts`
- **Yapılacaklar:** Mimarinin 7.4 tablosu uygulanır. Her ajan saf fonksiyondur, hata atmaz ve `AgentResult` döner. `metrics` alanına ölçüm ve eşik, `reasonFacts` alanına kısa gerçekler yazılır. Cost ajanı fiyat hesabı için `lib/pricing/math.ts`'i kullanır; o dosya henüz yoksa geçici bir yerel fonksiyonla başlar.
- **Hemen test:** Her ajan bitince o ajanın testi yazılır:
  - **Market:** -501 / -500 / 0 / 500 / 501 BPS; eski veri → ABSTAIN
  - **Risk:** her profil için eşik-1 / eşik / eşik+1; `low ≤ 0`; `high < low`; eski veri
  - **Cost:** geçerli teklif, eski teklif, fiyat sınırı aşımı, `quoteOut < priceFloor`, teklif yok
- **Commit:** (1) market + test, (2) risk + test, (3) cost + test

### T07 · Fiyat matematiği (TypeScript)
- **Kim:** Emircan · **Kontrol eden:** Cuma · **Zaman:** 21:15–22:30 · **Bekler mi?:** T05 vektörleri (≈ 21:00)
- **Dosyalar:** `lib/pricing/math.ts`, `__tests__/price-math.test.ts`
- **Yapılacaklar:** PriceMath.sol'un birebir TS karşılığı yazılır, **yalnızca `bigint`** kullanılır.
- **Hemen test:** Vektörlerin tamamı geçiyor.
- **Commit:** (1) math.ts, (2) testler

### T08 · TradeVault (manuel) + yerel deploy + mock testleri
- **Kim:** Cuma · **Kontrol eden:** Çeçen · **Zaman:** 22:30 → 4 Ara 11:00 · **Bekler mi?:** T05
- **Dosyalar:** `contracts/TradeVault.sol`, `adapters/SwapRouter02Adapter.sol`, `mocks/MockERC20.sol`, `mocks/MockSwapRouter.sol`, `script/DeployLocal.s.sol`, `test/TradeVault.t.sol`
- **Yapılacaklar:**
  1. **İlk iş (≈ 00:30): `DeployLocal.s.sol` + mock'lar.** MockUSDC, MockWETH, MockSwapRouter ve TradeVault yerel zincire kurulur, demo cüzdanına MockUSDC basılır. Bu commit edilince **diğerleri yerel zincirde kontratla çalışmaya başlar.**
  2. Mimarinin 6.2–6.4 bölümleri. Otonom fonksiyonlar bu aşamada `revert("NOT_IMPLEMENTED")` döner. `previewMinOut` ve `executed` yazılır.
- **Hemen test** (her biri yazıldığı anda):
  1. Başarılı takasta WETH `msg.sender`'a gidiyor.
  2. Çıktı tam `effectiveMin` ise kabul, `effectiveMin - 1` ise `InsufficientOutput`.
  3. Süresi geçmiş işlem → `DeadlineExpired`.
  4. Aynı `requestId` ikinci kez → `RequestAlreadyExecuted`.
  5. Başka kullanıcının fonu kullanılamıyor.
  6. Pause açıkken işlem reddediliyor; owner olmayan pause yapamıyor.
  7. İşlem sonunda router izni 0, kontratta token kalmıyor.
  8. Kayma > 500 → `SlippageTooHigh`.
- **Kanıt:** `forge test` çıktısı.
- **Commit:** (1) mock'lar + yerel deploy, (2) adaptör, (3) iskelet + previewMinOut, (4) executeBuy, (5) testler 1–4, (6) testler 5–8

### T09 · Karar motoru
- **Kim:** Emircan · **Kontrol eden:** Yılmaz · **Zaman:** 22:30–02:00 · **Bekler mi?:** T03. Ajanlar bitmeden elle yazılmış `AgentResult` nesneleriyle test edilir
- **Dosyalar:** `lib/decision/engine.ts`, `__tests__/decision-engine.test.ts`
- **Yapılacaklar:** Mimarinin 7.5 bölümü: manuel ve otonom mod, çift veto, eksik veya tekrarlı ajan.
- **Hemen test:** 8 kabul testi + **27 kombinasyon döngüsü**. Manuelde 3 PROPOSED / 24 NO_TRADE, otonomda 1 PROPOSED / 26 NO_TRADE.
- **Commit:** (1) engine, (2) kabul testleri, (3) 27 kombinasyon

### T10 · Arayüz: analiz bölümü (sahte veriyle)
- **Kim:** Yılmaz · **Kontrol eden:** Emircan · **Zaman:** 01:00 → 4 Ara 11:00 · **Bekler mi?:** T03
- **Dosyalar:** `lib/mock/analysis-fixtures.ts`, `components/agenttrust/ConditionsForm.tsx`, `AgentCard.tsx`, `PricePanel.tsx`, `DecisionPanel.tsx`, `MarketWarning.tsx`, `app/page.tsx`
- **Yapılacaklar:**
  1. **Fixtures:** 4 sahte `AnalysisResult` → PROPOSED, PROPOSED + Market uyarısı, COST_VETO, çift veto.
  2. **ConditionsForm:** Kullanıcı ondalıklı girer, bileşen değeri ham birime (string) çevirir; kayma %0–5 ile sınırlı.
  3. **AgentCard:** Oy rozeti, metrikler, gerekçe.
  4. **PricePanel:** "Market price" ve "Quoted buy price" ayrı etiketlerle.
  5. **DecisionPanel + MarketWarning:** Onay kutusu işaretlenmeden "Continue" düğmesi kapalı.
- **Hemen test:** Her bileşen için 4 senaryonun ekran görüntüsü.
- **Commit:** (1) fixtures, (2) form, (3) kartlar + fiyatlar, (4) karar + uyarı

### T11 · Teklif adaptörü
- **Kim:** Çeçen · **Kontrol eden:** Emircan · **Zaman:** 4 Ara 08:00–11:00 · **Bekler mi?:** T04 (aynı kişi), T07
- **Dosyalar:** `lib/uniswap/quote.ts`, `lib/uniswap/mock.ts`, `__tests__/quote.test.ts`
- **Yapılacaklar:** viem ile `QuoterV2.quoteExactInputSingle` çağrılır ve `Quote` döner. `mock.ts` sabit bir teklif döner.
- **Hemen test:** Mock ile birim testi + test ağında gerçek çağrı (çıktı > 0).
- **Commit:** (1) quote.ts, (2) mock + testler

### T12 · Piyasa verisi adaptörü
- **Kim:** Emircan · **Kontrol eden:** Çeçen · **Zaman:** 4 Ara 09:00–11:30 · **Bekler mi?:** Hayır
- **Dosyalar:** `lib/market-data/provider.ts`, `coingecko.ts`, `mock.ts`, `__tests__/market-data.test.ts`
- **Yapılacaklar:** Mimarinin 7.2 bölümü: string → `X8` bigint dönüşümü, 30 sn önbellek, tazelik kontrolü.
- **Hemen test:** Gerçek çağrı + sahte JSON ayrıştırma testi + eski veri testi.
- **Commit:** (1) provider + mock, (2) coingecko, (3) testler

### T13 · Deploy + fork testi + TradeVault üzerinden gerçek takas ⚠️ GÜNÜN KANITI
- **Kim:** Çeçen · **Kontrol eden:** Cuma · **Zaman:** 4 Ara 11:00–18:00 · **Bekler mi?:** T08 (≈ 11:00) ve T04
- **Dosyalar:** `script/DeployTradeVault.s.sol`, `test/TradeVaultFork.t.sol`, README "Deployed contracts" bölümü
- **Yapılacaklar:**
  1. Test ağı fork'unda gerçek SwapRouter02 ile TradeVault takası test edilir.
  2. Test ağına deploy edilir ve blok gezgininde doğrulanır.
  3. Kontrat adresi gruba ve README'ye yazılır (`deployedContracts.ts` SE2 tarafından otomatik güncellenir).
  4. `cast` ile USDC approve + `executeBuy` yapılarak **TradeVault üzerinden gerçek takas** gerçekleştirilir.
- **Hemen test:** Fork testi geçiyor; gerçek takas sonrası WETH bakiyesi arttı.
- **Kanıt:** **Doğrulanmış kontrat linki ve TradeVault takasının işlem linki.**
- **Commit:** (1) fork testi, (2) deploy scripti, (3) README adresi

### T14 · `/api/analyze` + şablon açıklamalar
- **Kim:** Emircan · **Kontrol eden:** Yılmaz · **Zaman:** 4 Ara 11:30–18:00 · **Bekler mi?:** T06, T09; T11 ve T12 yoksa `USE_MOCKS=true`
- **Dosyalar:** `lib/analysis/analyze.ts`, `app/api/analyze/route.ts`, `app/api/health/route.ts`, `lib/explain/templates.ts`, `__tests__/analyze.test.ts`
- **Yapılacaklar:** Mimarinin 7.1 akışı. Karar PROPOSED ise `buyParams` ve `minOuts` doldurulur. Şablon metinler İngilizce yazılır.
- **Hemen test:**
  - Mock ile: veri yok → NO_TRADE, teklif yok → NO_TRADE, normal durum → PROPOSED.
  - Gerçek veriyle: `curl` ile istek atılır.
- **Kanıt:** Gerçek veriyle dönen JSON.
- **Commit:** (1) analyze, (2) route + health, (3) templates, (4) testler

### T15 · Kontrat bağlantı hook'ları
- **Kim:** Cuma · **Kontrol eden:** Çeçen · **Zaman:** 4 Ara 11:00–19:00 · **Bekler mi?:** Hayır, kendi yerel deploy'u (T08) ile çalışır
- **Dosyalar:** `hooks/agenttrust/useUsdcAllowance.ts`, `hooks/agenttrust/useExecuteBuy.ts`, `lib/contract-errors.ts`
- **Yapılacaklar:**
  1. **useUsdcAllowance:** Allowance'ı okur, yalnızca `amountIn` kadar approve ister, receipt bekler.
  2. **useExecuteBuy:** `previewMinOut` sonucunu ekrandaki değerle karşılaştırır → `simulateContract` → gönderim → receipt → `TradeResult`.
  3. **contract-errors.ts:** Kontrat hata adlarını kullanıcı dostu İngilizce mesajlara çevirir.
- **Hemen test:** Önce yerel zincirde, T13 bitince test ağında basit bir test sayfasından approve + executeBuy.
- **Kanıt:** Hook'lar üzerinden yapılan takasın işlem linki.
- **Commit:** (1) allowance, (2) executeBuy, (3) hata çevirileri

### T16 · Arayüz: onay ve sonuç bölümü
- **Kim:** Yılmaz · **Kontrol eden:** Cuma · **Zaman:** 4 Ara 11:00–17:00 · **Bekler mi?:** Hayır (fixtures)
- **Dosyalar:** `components/agenttrust/ApprovalSummary.tsx`, `TxStatus.tsx`, `DecisionReceipt.tsx`
- **Yapılacaklar:**
  1. **ApprovalSummary:** Tutar, maks. fiyat, teklif, minimum WETH (3 değer), süre ve ağ gösterilir. **Değerler yalnızca `buyParams` ve `minOuts`'tan okunur, ekranda hesap yapılmaz.**
  2. **TxStatus:** Gönderildi, onaylandı, reddedildi ve kullanıcı reddetti durumları ile işlem linki.
  3. **DecisionReceipt:** Koşullar, 3 oy, karar, gerekçe kodları ve işlem linki.
- **Hemen test:** Sahte verilerle tüm durumların ekran görüntüsü.
- **Commit:** (1) özet, (2) durum, (3) makbuz

### T17 · ETHGlobal proje sayfası + README iskeleti
- **Kim:** Yılmaz · **Kontrol eden:** Emircan · **Zaman:** 4 Ara 17:00–20:00 · **Bekler mi?:** Hayır
- **Yapılacaklar:**
  - ETHGlobal panelinde proje oluşturulur (isim, kısa açıklama, repo linki).
  - README başlıkları: What it does · How it works · Architecture · Deployed contracts · Uniswap integration · Run locally · Team.
  - **21:00 geri bildirim oturumunda** projeyi Yılmaz anlatır, gelen yorumlar gruba yazılır.
- **Commit:** README iskeleti

### Gün 1 sonu kontrol (4 Ara 22:00)
- [ ] TradeVault test ağında ve doğrulanmış (T13)
- [ ] TradeVault üzerinden gerçek takasın işlem linki var (T13)
- [ ] `/api/analyze` gerçek piyasa verisi ve gerçek teklifle çalışıyor; ajan ve karar motoru testleri geçiyor (T06, T09, T14)
- [ ] Arayüz bileşenleri örnek veriyle çalışıyor (T10, T16)
- [ ] (Hedef dışı, olursa iyi) Hook'lar test ağında denendi (T15)
- [ ] Herkes en az 4 commit attı

---

## 6. GÜN 2 — 5 Aralık · Birleştirme günü

**Gün hedefi:** 20:00'de ana akış baştan sona çalışıyor.

### 09:00 – 12:00 · Dört parça paralel (kimse beklemiyor)

| Kişi | Görev |
|---|---|
| Emircan | T18 analiz hook'u + T20 yeniden kontrol |
| Çeçen | T21a: approve + imza düğmelerinin sayfaya bağlanması (T15 hook'ları ile) |
| Cuma | T22 kontrat son testleri |
| Yılmaz | T19 durum makinesi |

### T18 · Analiz hook'u ve arayüz ↔ API bağlantısı
- **Kim:** Emircan · **Kontrol eden:** Yılmaz · **Zaman:** 09:00–10:30
- **Dosyalar:** `hooks/agenttrust/useAnalysis.ts`, `app/page.tsx` (yalnızca analiz bölümü)
- **Yapılacaklar:** `ConditionsForm` → `/api/analyze` → kartlar, fiyatlar ve karar. Yükleniyor ve hata durumları gösterilir.
- **Hemen test:** Gerçek veriyle analiz ekranda görünüyor; mock ile 4 senaryo.
- **Commit:** (1) hook, (2) bağlantı

### T19 · İşlem durum makinesi
- **Kim:** Yılmaz · **Kontrol eden:** Çeçen · **Zaman:** 09:00–12:00
- **Dosyalar:** `hooks/agenttrust/useTradeFlow.ts`, `__tests__/trade-flow.test.ts`
- **Yapılacaklar:** Mimarinin 8.2 durum makinesi; geçişler saf bir `reducer` fonksiyonu olarak yazılır.
- **Hemen test:** Geçiş testleri, özellikle QUOTE_EXPIRED, USER_REJECTED ve yeniden analizde Market uyarısı onayının sıfırlanması.
- **Commit:** (1) reducer, (2) testler, (3) hook

### T20 · Yeniden kontrol (REVALIDATING)
- **Kim:** Emircan · **Kontrol eden:** Cuma · **Zaman:** 10:30–12:30
- **Dosyalar:** `lib/analysis/revalidate.ts`, `__tests__/revalidate.test.ts`
- **Yapılacaklar:** Hesap, `chainId`, `validUntil` ve piyasa verisinin tazeliği kontrol edilir. Biri bozuksa aynı `requestId` ile yeniden analiz yapılır.
- **Hemen test:** Her bozulma türü için ayrı birim testi.
- **Commit:** (1) revalidate, (2) testler

### T21 · Arayüz ↔ kontrat bağlantısı ⚠️
- **Kim:** Çeçen · **Kontrol eden:** Emircan · **Zaman:** 09:00–16:00
- **Dosyalar:** `app/page.tsx` (yalnızca işlem bölümü), `components/agenttrust/TradeActions.tsx`
- **Yapılacaklar:**
  - **T21a (09:00–12:00):** Approve ve imza düğmeleri T15 hook'larıyla `TradeActions.tsx` içinde bağlanır; yerel zincirde denenir.
  - **T21b (12:00–16:00):** `useTradeFlow` (T19) ve `revalidate` (T20) eklenir. İmza düğmesi yalnızca `previewMinOut` eşleşirse ve simülasyon başarılıysa açılır.
- **Hemen test:** T21a'dan sonra yerel zincirde takas; T21b'den sonra **arayüzden test ağında gerçek takas.**
- **Kanıt:** Arayüzden yapılan takasın işlem linki.
- **Commit:** (1) approve düğmesi, (2) imza düğmesi, (3) durum makinesi bağlantısı, (4) sonuç ekranı

### T22 · Kontrat son testleri ve demo sahnesi 3
- **Kim:** Cuma · **Kontrol eden:** Emircan · **Zaman:** 09:00–13:00
- **Dosyalar:** `test/TradeVault.t.sol`, `docs/DEMO.md` (sahne 3)
- **Yapılacaklar:** Eksik kenar durumları test edilir. `InsufficientOutput` testinin okunaklı çıktısı videoya hazırlanır (`forge test -vv --match-test`). Gas raporu alınır.
- **Hemen test:** `forge test` tamamı geçiyor.
- **Commit:** (1) ek testler, (2) DEMO.md sahne 3

### T23 · İngilizce video senaryosu + README içeriği
- **Kim:** Yılmaz · **Kontrol eden:** Cuma · **Zaman:** 12:00–16:00
- **Dosyalar:** `docs/DEMO.md` (senaryo), `README.md`
- **Yapılacaklar:** Bölüm 8'deki iskelet üzerinden saniye saniye İngilizce metin yazılır. README'nin What it does, How it works ve Architecture bölümleri doldurulur.
- **Commit:** (1) senaryo, (2) README

### T23b · Manuel entegrasyon desteği ve demo provası
- **Kim:** Cuma (13:00–16:00) ve Emircan (12:30–16:00)
- **Yapılacaklar:**
  - **Cuma:** Çeçen'in T21b işine destek; kontrat hata mesajlarının arayüzde doğru göründüğünün kontrolü; sahne 3 çıktısının provası.
  - **Emircan:** Sahne 1 ve 2'nin test ağında provası; Cost vetosunu tetikleyecek demo girdilerinin belirlenip `docs/DEMO.md`'ye yazılması; bulunan hataların sahiplerine atanması.
- **Kural:** Bu blokta **otonom moda ait kod yazılmaz.** Kapsam belgesi gereği otonom çalışma, manuel akış ve kritik kontroller tamamlandıktan sonra (kesme noktasında) başlar.
- **Commit:** Düzeltmeler ve `docs/DEMO.md` güncellemeleri.

### T24 · Uçtan uca test ⚠️ KESME NOKTASI ÖNCESİ
- **Kim:** **Herkes** (koordinasyon: Emircan) · **Zaman:** 16:00–19:30
- **Yapılacaklar:** Herkes kendi test cüzdanıyla tam akışı bir kez çalıştırır:
  1. Sahne 1: başarılı takas
  2. Sahne 2: Cost vetosunda hiç işlem gönderilmemesi
  3. Sahne 3: `InsufficientOutput` test çıktısı
  4. Market uyarısı, teklifin süresinin dolması, kullanıcının reddetmesi

  Bulunan her hata gruba yazılır ve ilgili dosyanın sahibine atanır.
- **Commit:** Herkes kendi düzeltmelerini commit eder.

### 🔴 20:00 · KESME NOKTASI
- **Ana akış çalışıyor mu?**
  - **Evet:** Faz 2 (otonom mod) başlar → T25–T28.
  - **Hayır:** Otonom mod iptal edilir, herkes hata düzeltmeye geçer ve T25–T28 yapılmaz.

### T25 · Otonom kontrat fonksiyonları
- **Kim:** Cuma · **Kontrol eden:** Çeçen · **Zaman:** 20:00 → 6 Ara 01:00
- **Dosyalar:** `TradeVault.sol`, `test/TradeVaultAutonomous.t.sol`
- **Yapılacaklar:** `setAgentPolicy`, `revokeAgent`, `executeBuyFor` (mimari 10.2). Ardından yeniden deploy edilip doğrulanır.
- **Hemen test:**
  - Yetkisiz ajan
  - Süresi geçmiş politika
  - İşlem başı ve günlük limit
  - İptal sonrası red
  - Politikadan gevşek fiyat veya kayma reddi
  - **Manuel testlerin tamamı hâlâ geçiyor.**
- **Commit:** (1) politika, (2) executeBuyFor, (3) testler, (4) yeni adres

### T26 · Otonom çalıştırıcı
- **Kim:** Emircan · **Kontrol eden:** Cuma · **Zaman:** 20:00 → 6 Ara 02:30
- **Dosyalar:** `lib/autonomous/runner-core.ts`, `lib/autonomous/log-store.ts`, `scripts/autonomous-runner.ts`, `app/api/autonomous/log/route.ts`
- **Yapılacaklar:** Mimari 10.1 ve 10.3. T25 deploy edilene kadar yerel zincirde çalışılır.
- **Hemen test:** Yerel zincirde NO_TRADE günlüğe yazılıyor; PROPOSED'da simülasyon çalışıyor. Ardından test ağında bir otonom takas yapılır.
- **Commit:** (1) log-store, (2) runner-core, (3) script, (4) log API

### T27 · Otonom politika ekranı
- **Kim:** Yılmaz · **Kontrol eden:** Çeçen · **Zaman:** 20:00 → 6 Ara 01:00
- **Dosyalar:** `app/autonomous/page.tsx`, `components/agenttrust/autonomous/PolicyForm.tsx`
- **Yapılacaklar:** Politika formu ve iki imza: toplam bütçe kadar approve ve `setAgentPolicy`. **Revoke** düğmesi her zaman görünür. T25 bitene kadar arayüz, Cuma'nın yerel zincire kurduğu ara sürüme bağlanır.
- **Hemen test:** Politika ayarlanır → zincirden okunur → iptal edilir.
- **Commit:** (1) form, (2) imzalar, (3) revoke

### T28 · Otonom durum ve günlük ekranı
- **Kim:** Çeçen · **Kontrol eden:** Emircan · **Zaman:** 20:00–23:00
- **Dosyalar:** `components/agenttrust/autonomous/RunnerStatus.tsx`, `ActivityLog.tsx`
- **Yapılacaklar:** Politika durumu, kalan süre ve bugünkü harcama/limit gösterilir; günlük `/api/autonomous/log`'tan 5 sn'de bir okunur.
- **Hemen test:** Önce sahte günlükle ekran görüntüsü, sonra gerçek çalıştırıcıyla.
- **Commit:** (1) durum, (2) günlük

### Gün 2 sonu kontrol (5 Ara 23:59)
- [ ] Arayüzden test ağında gerçek takas yapılabiliyor
- [ ] 3 demo sahnesi çalışıyor
- [ ] Video senaryosu hazır
- [ ] (Faz 2 başladıysa) otonom kontrat testleri geçiyor
- [ ] Herkes en az 4 commit attı

---

## 7. GÜN 3 — 6 Aralık · Teslim günü

**08:00 özellik dondurma · 14:00 kod dondurma · 18:00 ekip içi teslim · 20:00 resmî teslim**

### T29 · Otonom mod kararı
- **Kim:** Herkes · **Zaman:** 08:00
- **Kural:** Otonom mod 08:00'e kadar test ağında uçtan uca bir takas yapmadıysa arayüzden gizlenir ve videoda gösterilmez.

### 08:00 – 14:00 · Dört paralel iş

### T30 · Uniswap teslim şartları
- **Kim:** Çeçen · **Kontrol eden:** Emircan
- **Yapılacaklar:**
  1. `FEEDBACK.md` son haline getirilir.
  2. README "Uniswap integration" bölümüne **commit hash'li kod satırı linkleri** eklenir: `quote.ts` (QuoterV2), `SwapRouter02Adapter.sol` (`exactInputSingle`), `TradeVault.sol` (takas çağrısı).
  3. **Uniswap Developer Feedback Form** FEEDBACK.md linkiyle doldurulur: developers.uniswap.org/hackathon-feedback
- **Commit:** (1) FEEDBACK, (2) README Uniswap

### T31 · Kontrat bölümü ve sahne 3 kaydı
- **Kim:** Cuma · **Kontrol eden:** Çeçen
- **Yapılacaklar:** README'ye doğrulanmış kontrat linkleri ve örnek işlem linkleri eklenir. Son `forge test` çıktısı alınır. Sahne 3'ün terminal kaydı Yılmaz'a verilir.
- **Commit:** README kontrat bölümü

### T32 · Son regresyon ve demo hazırlığı
- **Kim:** Emircan · **Kontrol eden:** Yılmaz
- **Yapılacaklar:** `forge test` ve `yarn vitest` tek seferde çalıştırılır. Demo cüzdanında yeterli test ETH ve USDC olduğu kontrol edilir. README "Run locally" bölümü yazılır. Uygulamayı ekip dışından birine denetin.
- **Commit:** (1) son düzeltmeler, (2) Run locally

### T33a · Video provası
- **Kim:** Yılmaz · **Zaman:** 10:00–13:00
- **Yapılacaklar:** Senaryo bir kez baştan sona prova edilir, süre ölçülür ve eksik ekranlar gruba bildirilir.

### T33 · Demo videosu (İngilizce) ⚠️
- **Kim:** **Yılmaz** · **Kontrol eden:** Herkes izler · **Zaman:** 14:00–17:00
- **Yapılacaklar:** Bölüm 8'deki senaryoyla ekran kaydı ve İngilizce anlatım yapılır; video **2–4 dakika** olur ve **hızlandırılmaz.** Kayıt sırasında Emircan uygulamayı ve test ağı bağlantısını hazır tutar.
- **Kontrol:** Süre ≤ 4:00, hızlandırma yok, test sahneleri etiketli, işlem linkleri görünüyor.
- **Teslim:** Video ETHGlobal proje sayfasına yüklenir (platformun istediği şekilde).

### T34 · ETHGlobal teslimi
- **Kim:** Yılmaz (form) + Emircan (son kontrol) · **Zaman:** 17:00–18:00
- **Yapılacaklar:** Açıklama, ekran görüntüleri, video, repo linki ve sponsor seçimi (en fazla 3, Uniswap dahil). Repo public mi, `.env` repoda yok mu son kez kontrol edilir.
- **18:00:** **Teslim edildi.** 18:00–20:00 yalnızca yedek süredir.

### T35 · Jüri sunumu (23:00)
- **Kim:** **Yılmaz** sunar (İngilizce), **Emircan** teknik sorulara destek verir.
- **Hazırlık:** Uygulama açık ve çalışır durumda olmalı; jüri soruları ve cevapları (kapsam belgesi bölüm 9) gözden geçirilmiş olmalı.

---

## 8. Demo videosu — İngilizce senaryo iskeleti (Yılmaz)

| Süre | Sahne | Ekranda | Anlatım (özet) |
|---|---|---|---|
| 0:00–0:20 | Problem | Başlık | "AI trading bots are black boxes. Users can't see why they trade or whether their limits are respected." |
| 0:20–0:40 | Çözüm | Mimari şeması | "AgentTrust: three specialized agents, a deterministic decision engine, and an on-chain vault that enforces the user's limits." |
| 0:40–1:50 | Sahne 1: Başarılı takas | Form → ajan kartları → onay özeti → approve → sign → işlem linki | "Market, Risk and Cost agents each look at different data. Risk and Cost must both say YES. The user signs, and TradeVault swaps on Uniswap." |
| 1:50–2:30 | Sahne 2: Cost vetosu | Cost NO → NO_TRADE | "Even with two positive votes, a Cost veto means no transaction is sent." |
| 2:30–3:05 | Sahne 3: Kontrat koruması | Foundry test çıktısı (etiketli) | "If the real output falls even 1 wei below the minimum, the vault reverts. Shown here as a test." |
| 3:05–3:35 | (Varsa) Otonom mod | Politika → günlük → iptal | "In autonomous mode, the agent can only act within the user's on-chain policy, and the user can revoke it anytime." |
| 3:35–3:55 | Kapanış | Uniswap bileşenleri, testnet notu | "Built with Uniswap v3 on testnet. No real funds were used." |

> Otonom mod yoksa o sahne çıkarılır ve diğer sahneler uzatılır. Video **hızlandırılmaz.**

---

## 9. Bağımlılıklar ve bekleme süreleri

| Görev | Beklediği | Bekleme süresi | Beklerken ne yapılır? |
|---|---|---|---|
| T02, T03 | T01 | 30 dk | Metinler P1 ve P3'te hazır, sadece yapıştırılır |
| T04 | — | 0 | Repo gerekmez |
| T06 | T03 | ≈ 45 dk | Mimari 7.4'e göre iskelet yazılır |
| T07 | T05 vektörleri | ≈ 15 dk | — |
| T08 | T05 | 0 (aynı kişi) | — |
| T09 | T03 | 0 | Elle yazılmış `AgentResult` nesneleriyle test edilir |
| T10, T16 | T03 | 0 | Fixtures |
| T11 | T04 | 0 (aynı kişi) | — |
| T13 | T08 | 0 | Çeçen sabah T11 ile meşgul, T08 11:00'de bitiyor |
| T14 | T06, T09 | 0 | `USE_MOCKS=true` |
| T15 | T08 yerel deploy | 0 | Yerel zincir (≈ 00:30'dan itibaren hazır) |
| T21 | T15, T19, T20 | 0 | T21a sabah sadece hook'larla başlar, T19/T20 öğlen eklenir |
| T25–T28 | Kesme noktası; T26–T28 ayrıca T25'in yerel sürümü | ≈ 1 saat | Çalıştırıcı ve ekranlar önce mock kontratla yazılır |

```text
GÜN 1   Emircan: T01 → T03 → T07 → T09 ──────────→ T12 → T14
        Çeçen:   T04 (gece) ─────────────────────→ T11 → T13
        Cuma:    T02 → T05 → T08 (yerel deploy ≈00:30) ───→ T15
        Yılmaz:  T06 ──────→ T10 ────────────────→ T16 → T17

GÜN 2   Emircan: T18 → T20 → T23b (demo provası) → T24 → 🔴 → T26
        Çeçen:   T21a ──→ T21b ──────→ T24 → 🔴 → T28
        Cuma:    T22 → T23b (entegrasyon desteği) → T24 → 🔴 → T25
        Yılmaz:  T19 → T23 ──────────→ T24 → 🔴 → T27

GÜN 3   Emircan: T32 → video desteği → T34 kontrol → T35 destek
        Çeçen:   T30
        Cuma:    T31
        Yılmaz:  T33a → T33 → T34 → T35
```

---

## 10. Commit planı (kişi × gün)

| Kişi | Gün 1 (3–4 Ara) | Gün 2 (5 Ara) | Gün 3 (6 Ara) |
|---|---|---|---|
| **Emircan** | T01 (3), T03 (3), T07 (2), T09 (3), T12 (3), T14 (4) | T18 (2), T20 (2), T23b, T24, T26 (4) | T32 (2) |
| **Çeçen** | T04 (3), T11 (2), T13 (3) | T21 (4), T24, T28 (2) | T30 (2) |
| **Cuma** | T02 (1), T05 (3), T08 (6), T15 (3) | T22 (2), T23b, T24, T25 (4) | T31 (1) |
| **Yılmaz** | T06 (3), T10 (4), T16 (3), T17 (1) | T19 (3), T23 (2), T24, T27 (3) | DEMO.md / README son düzenlemeler, video linki |

Herkes **her gün en az 4 commit** atar. Gün 3'te commit sayısı az olanlar README, DEMO.md ve test düzeltmeleriyle katkı verir.

---

## 11. Sahiplik özeti

| Alan | Emircan | Çeçen | Cuma | Yılmaz |
|---|:-:|:-:|:-:|:-:|
| Repo kurulumu, ortak tipler | ● | | | ○ |
| Uniswap doğrudan takas, teklif | | ● | ○ | |
| Fiyat matematiği | ● (TS) | | ● (Solidity) | |
| TradeVault kontratı | ○ | ○ | ● | |
| Deploy + fork + gerçek takas | | ● | ○ | |
| Ajanlar | ○ | | | ● |
| Karar motoru, API, piyasa verisi | ● | ○ | | ○ |
| Kontrat hook'ları | | ○ | ● | |
| Arayüz bileşenleri | ○ | | ○ | ● |
| Durum makinesi | | ○ | | ● |
| Arayüz ↔ kontrat bağlantısı | ○ | ● | | |
| Otonom mod | ● (çalıştırıcı) | ● (günlük ekranı) | ● (kontrat) | ● (politika ekranı) |
| FEEDBACK.md, Uniswap formu | | ● | | |
| README | ○ | ○ | ○ | ● |
| **Demo videosu (İngilizce)** | ○ | | | ● |
| Jüri sunumu | ○ | | | ● |

● sorumlu · ○ kontrol eden veya destek
