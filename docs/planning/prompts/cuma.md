# AI prompts: Cuma Aksoy

AI tool: Google Antigravity CLI (Gemini).

This file collects the prompts Cuma gave to the AI assistant during the event, copied
from the task reports they sent to the team lead (report name = task IDs from
[../TASKS.md](../TASKS.md)). Each report lists only the prompts that were new in that task.
The text is kept as written, in Turkish; most task prompts were drafted by the team lead and pasted
by the member, followed by the member's own short follow-ups. Secrets (keys, seed phrases, RPC URLs,
`.env` values) were never included; the reports were scanned before publishing.
Prompts from tasks before these reports and from later tasks are added as they are collected.

---

# Report T25

## 4. Kullanılan Ana Promptlar (Gizli Bilgiler Çıkarılmış)

### 4.1 Cuma'nın kendi yazdığı ana yönlendirme promptları
1. **Kurulum ve proje inceleme (3 Ara):**
   > `hackaton.zip proji incele birazadan başlıyacağız kurulumlarım tammam mı bak tamamlanmayan kurulumlarımı yap`
2. **T02 + T05 başlangıç (3 Ara):**
   > `Ekip_Mesajlari.md bunu incele ben cumayım bunları yapıcan T02 kontrat arayüzleri (20:30–21:00) ~21:00 vektör dosyasını commit edip haber verecek → T05 PriceMath (22:30'a kadar)`
3. **Yerel tarayıcı doğrulaması (4 Ara):**
   > `benim tarayıcımda projeyi bi açsasana nasıl olmuş bakıcam`
4. **Devam yönlendirmesi (4 Ara):**
   > `biz dün neler yapmıştık hatırlıyormusun` / `şimdi o projeye devam edicez sana verdiğim promtlara göre hareket edicelsin aynı projeye devam edicez`

### 4.2 Ekip liderinden (Emircan) gelen ve AI aracına verilen ana görev promptları

#### A. T02 + T05 (3 Ara 20:20)
```text
T02 · Kontrat arayüzleri (20:30–21:00) · Kontrol eden: Çeçen
1) git checkout -b t02-interfaces
2) packages/foundry/contracts/interfaces/ITradeVault.sol (docs/ARCHITECTURE.md bölüm 6 ile birebir aynı)
3) packages/foundry/contracts/interfaces/ISwapRouter02.sol (Uniswap'ın resmi kaynağından, sadece exactInputSingle)
4) cd packages/foundry && forge build → hatasız olmalı
5) Commit: feat(contract): add ITradeVault and ISwapRouter02 interfaces → Push + PR

T05 · Test vektörleri + PriceMath (21:00–22:30) · Kontrol eden: Emircan
1) git checkout main && git pull && git checkout -b t05-price-math
2) İLK İŞ: packages/shared/vectors/price-math.json (en az 10 örnek) → commit + push
3) contracts/libraries/PriceMath.sol: ceilDiv, priceFloorMinOut, userApprovedMinOut, effectiveMinOut, quotedUsdcPerEthX6
4) test/PriceMath.t.sol: JSON'u vm.readFile ile okusun → forge test --match-contract PriceMath
5) Commit'ler: (1) vektörler (2) PriceMath (3) testler → PR
```

#### B. T08 Commit Bölme ve PR (3 Ara 20:52)
```text
1) T08'i parça parça ayır:
   (1) feat(contract): add mocks and DeployLocal script
   (2) feat(contract): add SwapRouter02Adapter
   (3) feat(contract): add TradeVault skeleton and previewMinOut
   (4) feat(contract): add executeBuy
   (5) test(contract): add TradeVault tests 1-4
   (6) test(contract): add TradeVault tests 5-8
2) git push -u origin t08-tradevault
3) PR'ı base olarak t05-price-math ile aç (kontrol eden: Çeçen).
```

#### C. T08 Havuz Ücreti Düzeltmesi + T15 Kontrat Hook'ları (3 Ara 20:58)
```text
GÖREV 1 — t08-tradevault dalında script/DeployLocal.s.sol içindeki LOCAL_POOL_FEE değerini 3000 yerine 500 yap.
yarn foundry:test geçsin → commit: "chore(contract): align local pool fee with Sepolia route (500)" → push.

GÖREV 2 — T15 · Kontrat bağlantı hook'ları (kontrol eden: Çeçen):
- Dosyalar: packages/nextjs/hooks/agenttrust/useUsdcAllowance.ts, useExecuteBuy.ts, lib/contract-errors.ts
- useUsdcAllowance: allowance oku; yetersizse SADECE amountIn kadar approve iste (sınırsız approve YOK); receipt bekle.
- useExecuteBuy: previewMinOut sonucunu ekrandaki effectiveMinOut ile karşılaştır → simulateContract → writeContract → receipt → TradeResult.
- contract-errors.ts: ITradeVault hata adlarını kullanıcı dostu İngilizce mesajlara çevir.
- Commit'ler: (1) feat(hooks): add useUsdcAllowance (2) feat(hooks): add useExecuteBuy (3) feat(lib): add contract error messages → push + PR.
```

#### D. T22 Kontrat Son Testleri + Demo Sahnesi 3 (3 Ara 21:23)
```text
GÖREV — T22 · Kontrat son testleri + demo sahnesi 3 (kontrol eden: Emircan):
- Dosyalar: packages/foundry/test/TradeVault.t.sol, docs/DEMO.md (sadece "Scene 3" bölümü)
- Eksik kenar durumlarını test et (amountIn=0/>MAX, maxUsdcPerEthX6=0, deadline==block.timestamp, düşük quoteOut'ta priceFloor koruması, az WETH çıktısında atomik geri alma, kullanıcı bazlı executed[user][requestId]).
- DEMO SAHNESİ 3: test_Demo_RevertWhen_OutputOneWeiBelowMin ve gerçek forge test -vv çıktısını + executeBuy gas değerini docs/DEMO.md'ye yaz.
- Commit'ler: (1) test(contract): add TradeVault edge case tests (2) docs(demo): add scene 3 revert demo → push + PR.
```

#### E. T13 Adım 1 Sepolia Fork Testi + Yorum Düzeltmesi (3 Ara 22:00 & 22:30)
```text
GÖREV — T13 adım 1 · Sepolia fork testi (gerçek SwapRouter02 ile TradeVault takası):
- Dosya: packages/foundry/test/TradeVaultFork.t.sol
- Rota: Sepolia · Uniswap v3 · USDC/WETH · fee 500 · SwapRouter02.exactInputSingle (adresler yalnızca resmi config'ten).
- SEPOLIA_RPC_URL env yoksa vm.skip(true) ile atla.
- Çalıştır: forge test --match-contract TradeVaultFork -vv ve env olmadan forge test.

Takip düzeltmesi (22:30):
- TradeVaultFork.t.sol içindeki _fundSepoliaUsdc yorumunu kodla (masterMinter prank) uyumlu hale getir; sadece yorum.
```

#### F. PR #12 İncelemesi + PR #6 Hata Eşlemeleri (3 Ara 22:20)
```text
GÖREV 1 — PR #12'yi incele (T16 onay/sonuç ekranları): ApprovalSummary yalnızca buyParams/minOuts okumalı, hesap yapmamalı; BigInt biçimlendirme, TxStatus 4 durum + Sepolia linki, Simulated etiketi, typecheck/lint kontrolü → Approve/Request changes.
GÖREV 2 — PR #6 (t15-contract-hooks): contract-errors.ts içine "Too little received" ve "STF" eşlemelerini ekle, push et.
```

#### G. T21a Approve & İmza Düzeltmeleri + PR #16 İncelemesi (4 Ara 00:00 & 00:40)
```text
GÖREV — T21a · Approve ve imza düğmeleri, YEREL zincirde (kontrol eden: Emircan):
- Dosyalar: packages/nextjs/components/agenttrust/TradeActions.tsx, packages/nextjs/app/page.tsx
- Akış: cüzdan bağla → Approve USDC (tam amountIn) → previewMinOut + simulateContract korumalı Sign trade → TxStatus + DecisionReceipt.
- Commit'ler: approve button, sign trade button with preview/simulate guard, tx status & receipt.

Takip (00:40):
- GÖREV 1 (PR #18): USDC adresini analiz verisinden değil TradeVault.USDC()'den oku, quote.tokenIn uyumsuzluğunu kilitle, mock quote uyarısı ve async preflight iptal koruması ekle.
- GÖREV 2: PR #16 (t19-trade-flow) incele ve Approve/Request changes bırak.
```

#### H. PR #21 İncelemesi + T25 Otonom Kontrat Fonksiyonları (4 Ara 14:40)
```text
GÖREV 1: PR #21'i incele (DeployTradeVault.s.sol, docs/scripts/t13-vault-swap.sh, README):
- WrongChain (11155111), MissingCode (USDC/WETH/router), docs/UNISWAP_NOTES.md adres uyumu, private key yok, forge build && forge test → gh pr review 21.

GÖREV 2: T25, otonom kontrat fonksiyonları (dal: t25-autonomous-contract, main'den):
- Dosyalar: packages/foundry/contracts/TradeVault.sol, packages/foundry/test/TradeVaultAutonomous.t.sol (ITradeVault.sol KİLİTLİ).
- setAgentPolicy, revokeAgent, executeBuyFor fonksiyonlarını ARCHITECTURE.md 10.2'ye göre yaz.
- Ayrı testler: yetkisiz ajan, süresi geçmiş politika, işlem başı limit, günlük limit (+ ertesi gün sıfırlanması), iptal sonrası red, gevşek fiyat/kayma reddi, başarılı otonom alım; tüm manuel testler geçmeye devam etsin.
- DeployLocal.s.sol yeni fonksiyonlarla çalışsın; Sepolia'ya yeniden deploy etme.
- Commit'ler: (1) politika (2) executeBuyFor (3) testler → push + PR (inceleyen Çeçen).
```

---

---

# Report T25b

## 4. Bu Görevde AI Aracına Verilen Yeni Promptlar
*(Önceki raporda yer alanlar tekrar edilmemiştir; gizli bilgi içermez.)*

### 4.1 Emircan'dan gelen ve AI aracına verilen yeni görev promptu (`Cuma4.md`, 4 Ara 15:35)
```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust), repo WSL'de ~/agenttrust.
Repodaki CLAUDE.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

GÖREV 1: T18 incelemesi (Emircan; arayüz artık gerçek /api/analyze'dan besleniyor).
- Dal: t18-ui-live-analysis (PR #23 üstüne kurulu).
- Çalıştır: cd packages/nextjs && yarn vitest run && yarn check-types.
- Kontrol listesi: lib/format.ts sadece biçimlendirme mi, ApprovalSummary hâlâ buyParams/minOuts'tan mı okuyor,
  useAnalysis eski isteği iptal edip geç gelen yanıtı yok sayıyor mu, cüzdansız analiz + imza cüzdan gereksinimi mantıklı mı,
  scaffold.config.ts yerel zincir akışını koruyor mu.
- Sonuç: gh pr review <no> --approve veya --request-changes.

GÖREV 2: Otonom yol için Sepolia fork testi (yeni dal: t25b-autonomous-fork-test).
- Dosya: packages/foundry/test/TradeVaultFork.t.sol (mevcut iki teste dokunmadan yeni test ekle).
- Senaryo (gerçek Sepolia SwapRouter02 ile): user setAgentPolicy → USDC approve → agent executeBuyFor → WETH user'a gider,
  ajan hiç token tutmaz; politika limitini aşan ikinci çağrı PolicyLimitExceeded ile reddedilir.
- SEPOLIA_RPC_URL yoksa vm.skip(true) ile atla.
- Çalıştır: forge test --match-contract TradeVaultFork -vv (RPC'li) ve forge test (RPC'siz).
- Commit: test(contract): add autonomous fork test against Sepolia SwapRouter02. Push + PR (inceleyen Çeçen).

GÖREV 3: docs/DEMO.md'ye "Scene 4: Autonomous mode" (İngilizce, kısa) ekle: politika kurulumu, Market+Risk+Cost hepsi YES,
limit aşımında kontrat reddi, revoke ile durdurma ve ARCHITECTURE 10.5 demo şeffaflık notu.
- Commit: docs(demo): add autonomous scene outline.
```

---

---

# Report T26a

## 4. Bu Görevde AI Aracına Verilen Yeni Promptlar
*(Önceki raporlardaki promptlar tekrar edilmemiştir; gizli bilgi içermez.)*

### 4.1 Cuma'nın kendi yazdığı kısa yönlendirme
> `bu projeyi nasıl görebilirim` / `yazıyorum ama olmuyor` *(yerel sunucuyu başlatıp tarayıcıda görüntüleme)*

### 4.2 Emircan'dan gelen yeni görev promptu (`Cuma5.md`, 4 Ara 15:35)
```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust), repo WSL'de ~/agenttrust.
Repodaki CLAUDE.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

GÖREV 1: PR #29 incelemesi (Yılmaz, T23: video senaryosu + README).
- ETHGlobal video kuralları (2:00–4:00, hedef ~3:30, hızlandırma yok, AI/TTS yok, telefon çekimi yok, ≥720p,
  giriş ≤20 sn, slaytta ≤4 madde), testnet/market fiyat farkı, demo koşulları (High risk) ve README adres/link kontrolü → gh pr review 29.

GÖREV 2: T26a, otonom günlük deposu ve API ucu (dal: t26a-autonomous-log, taban: main veya t28-autonomous-status).
- Dosyalar: packages/nextjs/lib/autonomous/log-store.ts, app/api/autonomous/log/route.ts,
  __tests__/autonomous-log.test.ts, .gitignore (packages/nextjs/.data/). types.ts DEĞİŞTİRİLMEZ.
- log-store.ts: DEFAULT_LOG_PATH, appendLogEntry, readLogEntries (JSONL, Zod doğrulama, en yeni en başta,
  dosya yoksa [], bozuk satır atlama, limit varsayılan 50 / maks 200).
- route.ts: GET 200 { entries }, Cache-Control: no-store, runtime nodejs, dynamic force-dynamic,
  ?limit= (1..200, geçersizse 50), 500 { error: "INTERNAL_ERROR" } (yol/env/stack yok).
- Test: os.tmpdir ile ekle/oku, sıralama, limit, bozuk satır, dosya yok [], geçersiz kayıt hatası.
- Kontrol: vitest, check-types, next:lint. Commit'ler ayrı ayrı → Push + PR (inceleyen Emircan).

GÖREV 3: Çeçen'in T20 PR'ı açılınca incele (revalidate) → approve / request-changes.
```

---

---

# Report T31

## 4. Bu Görevde AI Aracına Verilen Yeni Promptlar
*(Önceki raporlardakiler tekrar edilmemiştir; gizli bilgi içermez.)*

### 4.1 Emircan'dan gelen yeni görev promptu (`Cuma6.md`, 4 Ara 15:57)
```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust), repo WSL'de ~/agenttrust.
Repodaki CLAUDE.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

GÖREV 1: PR #31 incelemesi (Çeçen, T28: RunnerStatus + ActivityLog).
- Çalıştır: cd packages/nextjs && yarn vitest run && yarn check-types && yarn next:lint.
- Kontrol: lib/autonomous/types.ts birebir mi, ActivityLog 5 sn polling + 404/ağ hatasında fixture + "Simulated log"
  + sahte tx linklenmemesi, RunnerStatus iptal/süre dolumu "inactive" + spentDay UTC gün kontrolü, gizli bilgi/uydurma adres yok.
- Sonuç: gh pr review 31 --approve / --request-changes.

GÖREV 2: PR #34 ikinci incelemesi (Çeçen, T21b: imzalı takas akışı). Yerelde uçtan uca dene:
- gh pr checkout 34; yarn chain + yarn deploy --file DeployLocal.s.sol + yarn start.
- Simüle "All agents approve" → Analyze → Continue → Approve → Sign → CONFIRMED.
- 90 sn bekleyip QUOTE_EXPIRED'da yalnızca "Analyze again" açık mı?
- Cüzdan/ağ değişince imza kapanıyor mu (ACCOUNT_CHANGED / CHAIN_MISMATCH)?
- deployedContracts.ts geri al. Sonuç: gh pr review 34 --comment -b "...".

GÖREV 3: docs/DEMO.md "Recording checklist" (kısa, İngilizce, dal: t31-recording-checklist, main'den).
- Kayıttan önce: test hesabı, Sepolia, test USDC/ETH, ≥1280x720, bildirimler kapalı, ekranda gizli bilgi yok.
- Sahne sırası ve her sahne için başlangıç durumu.
- Commit: docs(demo): add recording checklist. PR (inceleyen Yılmaz).
```

---

---

# Report T26-review

## 4. Bu Görevde AI Aracına Verilen Yeni Promptlar
*(Önceki raporlardakiler tekrar edilmemiştir; gizli bilgi içermez.)*

### 4.1 Emircan'dan gelen yeni görev promptu (`Cuma7.md`, 4 Ara 16:25)
```text
GÖREV 1: #37'ye küçük ek: Scene 4'te kayma "BPS" yazıyor, formda % giriliyor. Metni % ile yaz (gerekirse parantez içinde BPS).
Videoda politikadaki fiyat limitinin tekliften ~%5 yüksek ayarlandığının söyleneceğini de ekle (ARCHITECTURE 10.5).
- Commit: docs(demo): use percent for slippage in Scene 4. #37'ye push et.

GÖREV 2: T26 PR incelemesi + YEREL Anvil'de uçtan uca deneme (dal t26-autonomous-runner).
- Çalıştır: cd packages/nextjs && yarn vitest run && yarn check-types && yarn next:lint.
- Kontrol: runner-core politika önceliği, autonomous mod (Market YES zorunlu), PROPOSED değilse işlem yok,
  simülasyon başarısızsa gönderim yok, cooldown ve MAX_TRADES_PER_RUN, hata mesajlarında URL/anahtar yok, anahtar yazdırılmıyor.
- Yerel Anvil denemesi: /autonomous politika kur → yarn runner (CONFIRMED + canlı ActivityLog) → Revoke → sonraki turda
  "POLICY_NOT_SET" bir kez yazılıyor, işlem yok. Bitince deployedContracts.ts geri al, .env.local commit etme.
- Sonuç: gh pr review <no> --approve / --request-changes; ekran görüntüsü.
```

### 4.2 Ek yönlendirme (4 Ara 16:26)
```text
T26 PR açıldı: #38 (dal t26-autonomous-runner), inceleyen sensin. Yerel Anvil denemesine başlayabilirsin.
Ayrıca Yılmaz #37'de değişiklik istedi: kontrol listesine video kuralları için ayrı maddeler ekle
(son video 2:00–4:00, en az 720p, normal hız, ekip üyesinin kendi sesi, AI/TTS yok, telefon çekimi yok).
```

---

# Report T34b

## 4. Bu Görevde AI Aracına Verilen Yeni Promptlar
*(Önceki raporlardakiler tekrar edilmemiştir; gizli bilgi içermez.)*

### 4.1 Emircan'dan gelen yeni görev promptu (`Cuma10.md`, 4 Ara 16:40)
```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust), repo WSL'de ~/agenttrust.
Repodaki CLAUDE.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

GÖREV 1: #37'yi bitir. Yılmaz tekrar değişiklik isterse aynı dalda düzelt ve push et (yeni commit, amend yok).

GÖREV 2: Simüle modda analyzedFor düzeltmesi (#34'te bulduğun not). Dal: t34b-simulated-wallet (main'den).
- Simüle analiz, yapıldığı andaki cüzdana sabitlensin; cüzdan değişince eski analizle işlem butonu açılmasın.
- Önce sorunu gösteren test yaz, sonra düzelt. Canlı analiz yoluna dokunma; "Simulated" etiketi kalsın.
- vitest, check-types, next:lint geçsin. Commit: fix(trade): pin simulated analysis to the analysed wallet.
- PR (inceleyen Çeçen).

GÖREV 3: Çeçen'in scaffold okumaları PR'ı (t28c-scaffold-reads) açılınca incele:
- Davranış aynı mı (Active/Inactive, kalan günlük limit, süre dolması)? Yalnızca RunnerStatus ve testi mi değişmiş?
- Sonuç: gh pr review <no> --approve veya --request-changes.
```

---

# Report T35

## 5. Bu Görevde AI Aracına Verilen Yeni Promptlar
*(Önceki raporlardakiler tekrar edilmemiştir; gizli bilgi içermez.)*

### 5.1 Emircan'dan gelen güncellenmiş görev promptu (`Cuma10.md`, 4 Ara 20:42)
```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust), repo WSL'de ~/agenttrust.
Repodaki CLAUDE.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

GÖREV 1: PR #43 incelemesi (Yılmaz, docs/DEMO.md otonom sahne). İnceleyen artık sensin.
- Sahne 4 sayfadaki gerçek bileşenlerle (RunnerStatus, ActivityLog) ve README "Run the autonomous runner" ile uyumlu mu?
- Simüle kayıtlar gerçekmiş gibi anlatılmıyor mu? Demo koşulları (≈47k USDC/ETH, ~%5 fiyat payı) söyleniyor mu?
- Sonuç: gh pr review 43 --approve veya --request-changes.

GÖREV 2: Kendi promptlarını repoya ekle (dal: cuma-prompts, dosya: docs/planning/prompts/cuma.md).
- Report T34b bölümünü mevcut biçimle ekle, gizli bilgi/Windows yolu çıkar, kod blokları dengeli olsun.
- Commit: docs(planning): add Cuma's latest task prompts. PR (inceleyen Yılmaz).

GÖREV 3: /api/health INVALID_CONFIG düzeltmesi (dal: t35-health-config, main'den).
- Dosyalar: app/api/health/route.ts (+ gerekirse lib/env.ts) ve test.
- Hata olunca hangi env DEĞİŞKEN ADLARININ eksik/yanlış olduğunu dönsün ("invalid": [...]). ASLA değer, URL ya da anahtar dönmesin.
- Önce test, sonra düzelt. vitest, check-types, next:lint. Commit: fix(health): name the invalid env variables. PR (inceleyen Yılmaz).

GÖREV 4: #42'deki kırılgan testi sağlamlaştır (dal: t34c-test-cleanup, yalnızca simulated-wallet.test.ts).
- Commit: test(trade): check wallet pinning by behaviour. PR (inceleyen Yılmaz).
```

### 5.2 Emircan'dan gelen T36 görev promptu (`Cuma11.md`, 4 Ara 21:09)
```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust), repo WSL'de ~/agenttrust.
Repodaki CLAUDE.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

GÖREV 1: #46'yı Yılmaz'ın isteğine göre düzelt (aynı dal t34c-test-cleanup, yeni commit; amend yok).
- İstek: test, simüle analizde sayfanın BAĞLI cüzdanı TradeActions'a aktardığını da doğrulamalı
  (yalnızca saf fonksiyonlar değil). Örn. app/page.tsx'te TradeActions'a giden analyzedFor/wallet değerini üreten
  küçük saf yardımcıyı çıkarıp onu test et ya da sayfayı Testing Library ile render edip props'u kontrol et.
  page.tsx'i metin olarak okuma (readFileSync) YOK.
- Davranış değişmesin. vitest, check-types, next:lint. Sonra Yılmaz'a yeniden inceleme iste: gh pr edit 46 --add-reviewer YilmazD90

GÖREV 2: PR #47 incelemesi (Yılmaz'ın prompt PR'ı, yalnızca docs/planning/prompts/yilmaz.md).
- Kod blokları dengeli mi, gizli bilgi (anahtar, RPC URL, e-posta) yok mu, metin değiştirilmemiş mi?
- Sonuç: gh pr review 47 --approve veya --request-changes -b "...".

GÖREV 3: T35 promptunu cuma.md'ye ekle (rapordaki "5.1 Cuma10.md" bölümü + bu mesaj).
- Dal: cuma-prompts-2 (main'den; #45 main'de). Yalnızca docs/planning/prompts/cuma.md.
- Commit: docs(planning): add Cuma's T35 prompts. PR (inceleyen Yılmaz).
```
## 6. 5 Aralık'ta AI Aracına Verilen Promptlar

### 6.1 PR #53 incelemesi ve T41 ENS ajan kimliği (`Cuma_ENS_5Ara.md`, 5 Ara)
```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust), repo WSL'de ~/agenttrust.
Scaffold-ETH 2 (Foundry + Next.js), viem 2.57, wagmi, zod, Vitest, yarn 4. Ağ: Sepolia (11155111).
Repodaki CLAUDE.md, AGENTS.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

AMAÇ: ETHGlobal "Best Integration of AI Agents with ENSv2" ödülü (ENS). Ajanımızın ENS adı, ajanın KİMLİĞİNİ ve
DOĞRULANABİLİRLİĞİNİ gerçekten iyileştirmeli; süs olmamalı.
Ödül şartları:
- ENS'in ajanın kimliğini veya bulunabilirliğini nasıl iyileştirdiği açıkça görülmeli; kozmetik ekleme yetmez.
- Ajan adları Sepolia'da kayıtlı olmalı ve çözümlenmeli (resolve).
- Demo çalışır olmalı, SABİT KODLANMIŞ DEĞER YOK.

GÖREV 0 (ÖNCE BU): PR #53 incelemesi (Çeçen, History sekmesi; inceleyen sensin).
- gh pr checkout 53; packages/nextjs içinde yarn vitest run, yarn check-types, yarn next:lint.
- fromBlock TRADE_VAULT_DEPLOY_BLOCK (12269649n) kullanılıyor mu, örnek/simüle veri yok mu, hata metninde RPC URL/ham hata sızmıyor mu, explorerTxUrl lib/explorer.ts'e taşınmış mı, mobil menüde History okunur mu kontrol et.
- Sonuç: gh pr review 53 --approve veya --request-changes -b "...".

YAPILACAKLAR (dal: t41-ens-agent-identity, güncel origin/main'den):
1. Saf yardımcılar + testler (packages/nextjs/lib/ens/agent-identity.ts, __tests__/ens-agent-identity.test.ts):
   isEnsName, resolveAgentInput, verifyAgentIdentity, readAgentProfile (ENSIP-26 agent-context, agent-endpoint[web], agenttrust.status).
   Commit: feat(ens): resolve and verify the agent's ENS name
2. Autonomous sayfası: PolicyForm adres veya ENS adı kabul etsin ve çözülen adresi göstersin; RunnerStatus ters/ileri doğrulama rozeti (Verified / Name mismatch); AgentIdentityCard profil ve Sepolia ENS App linki (veri yoksa gizli).
   Commit: feat(ens): show and verify the agent's ENS identity on the autonomous page
3. Runner: RUNNER_AGENT_ENS verilmişse adı çözüp ajan cüzdanıyla eşleşmiyorsa dursun (lib/env.ts, .env.example, test).
   Commit: feat(runner): check the agent's ENS name before trading
3b. Ajan kendi durumunu ENS'e yazar (ENSv2 PermissionedResolver.setText ile devredilmiş agenttrust.status anahtarı); alım CONFIRMED olunca { lastTx, at, spentTodayUsdc6, trades } yazar, başarısız olursa alımı etkilemez; AgentIdentityCard bunu zincirdeki SwapExecuted ile karşılaştırır.
   Commit: feat(ens): let the agent publish its own status to its ENS name
4. README'ye kısa "ENS agent identity" bölümü. Commit: docs(readme): explain the agent's ENS identity
5. Kontroller: yarn vitest run, yarn check-types, yarn next:lint. PR #57 aç, inceleyen: YilmazD90.
```

### 6.2 T41b ENS durum yetkisi calldata düzeltmesi ve doğrulama betiği (`Cuma_ENS_Duzeltme_5Ara.md`, 5 Ara)
```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust), dal t41-ens-agent-identity, PR #57.
Repodaki CLAUDE.md, AGENTS.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

SORUN: T41 raporundaki grantSetterRoles adımında verilen setter calldata'sı hatalı (ilk 32 baytlık kelimede 8 sıfır eksik; 450 karakter yerine 458 karakter olmalı).

YAPILACAKLAR:
1. Nedenini bul ve testle kanıtla: setText("0x", "agenttrust.status", "") için beklenen tam 458 karakterlik hex'i teste yaz ve kodun çıktısıyla karşılaştır.
2. Salt okuma betik ekle: packages/nextjs/scripts/ens-grant-status-role.ts (RUNNER_AGENT_ENS ve ajan adresi env/argümandan; sabit değer yok; resolver'ı bulur, setter calldata + kaynak kimliğini üretir, grantSetterRoles çağrısını eth_call ile simüle eder, işlem göndermez, anahtar istemez, çıktıya RPC URL veya anahtar yazmaz, hazır cast send komutunu yazdırır).
   Commit: feat(ens): print and simulate the status-role grant from code
3. Betiği gerçek demo adıyla çalıştır ve çıktıyı rapora aynen yapıştır.
4. main'i dala merge et (rebase yok), yarn vitest run, yarn check-types, yarn next:lint --max-warnings=0 çalıştır, PR #57'ye push et.
```

### 6.3 Otonom runner kontrolü ve PR #61 ActivityLog anahtar düzeltmesi (5 Ara)
```text
1. Otonom runner'ı başlat.
2. Konsolda "Encountered two children with the same key, ... Keys should be unique" hatası veriyor, neden? (ActivityLog satır anahtarı aynı saniyede SUBMITTED ve CONFIRMED kayıtları için çakışıyordu -> status alanını anahtara ekleyip testle kanıtla, PR #61).
3. Güncel main'i çek ve runner'ı yeniden başlat; her seferinde bir SUBMITTED bir CONFIRMED olması aynı alım işlemi için mi kontrol et.
```

### 6.4 PR #62 form kenarlık kontrastı düzeltmesi (`t46-theme`, 5 Ara)
```text
AgentTrust PR #62 (dal t46-theme), Yılmaz'ın "changes requested" yorumunu düzelt. gh pr checkout 62.
Sorun: packages/nextjs/styles/globals.css:128 içindeki %30 opak kenarlık yüzünden form alanlarının sınırı kart zeminine karşı açık temada ~2,1:1, koyu temada ~2,3:1 kontrast veriyor (Manual formu ve Autonomous PolicyForm). WCAG 1.4.11 en az 3:1 ister.
Yapılacak: alan kenarlığını, komşu kart zeminine karşı İKİ temada da en az 3:1 sağlayan bir tema rengiyle belirginleştir (sabit hex'i bileşene yazma, tema değişkeni kullan). Mevcut kontrast testine bu eşleşmeyi (alan kenarlığı / kart zemini, iki tema) ekle; test 3:1 altında kırılsın.
Commit: fix(ui): make form field borders meet 3:1 contrast in both themes
main'i dala al (git fetch origin && git merge origin/main, rebase yok). packages/nextjs içinde yarn vitest run, yarn check-types, yarn next:lint --max-warnings=0. Hook atlama yok (--no-verify yok). Push et, PR'a "düzeltildi" yaz, Yılmaz'dan yeniden inceleme iste.
```

### 6.5 T47 Autonomous sayfası sadeleştirme ve Footer temizliği (`Cuma_Autonomous_Frontend_5Ara.md`, 5 Ara)
```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust). Scaffold-ETH 2 (Next.js, DaisyUI 5, Tailwind 4), Vitest, yarn 4. Ağ: Sepolia.
Repodaki CLAUDE.md, AGENTS.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

AMAÇ: Autonomous sayfası (/autonomous) ilk kez gelen birine "ajan ne yapıyor, ben neye izin veriyorum, sırada ne var" sorusunu kendisi cevaplasın. Manual sayfasındaki (PR #55) sadelik ve dil örnek alınsın. DAVRANIŞ DEĞİŞMEZ; yalnızca görünüm, yerleşim ve metin.

Dal: güncel origin/main'den t47-autonomous-clarity.
Yapılacaklar:
1. Üste 3 adımlı şerit ("1 Set your limits -> 2 Approve USDC and sign the policy -> 3 The agent trades only inside them"), saf yardımcı fonksiyon + test.
2. B4: Cüzdan yokken tek merkezî boş durum kutusu (HistoryEmptyState uyumlu); 7 pasif alan ve pasif düğmeler gizli.
3. Politika alanlarına sade İngilizce yardım metinleri (Allowance, Per-trade limit, Daily limit, Max price, Max slippage, Expiry).
4. B7: Politika form hatası 1. Approve USDC düğmesinin hemen üstünde görünsün, hatalı alan işaretlensin (saf doğrulama testi).
5. B5: Activity log satırları özet cümle + ajan başına satır + ikincil kodlar; yinelenen NO_TRADE NO_TRADE rozeti tekilleştirilsin; PR #61 satır anahtarı korunsun. (Yılmaz incelemesi sonrası ek düzeltme: oy rozetleri her zaman yapısal e.votes alanından gelsin, kısmi/çelişen açıklama metinleri regresyon testiyle korunsun.)
6. B3: Footer'dan şablon fiyat rozeti (useFetchNativeCurrencyPrice) ve Faucet kaldırılsın; GitHub, Built on Scaffold-ETH 2 ve tema düğmesi kalsın.
7. Yalnızca tema sınıfları; sabit hex yok. Mobil (390x844) + masaüstü (1280x900) açık/koyu ekran görüntüleri.
Kontroller: yarn vitest run, yarn check-types, yarn next:lint --max-warnings=0. PR #64 aç, inceleyen: YilmazD90.
```

### 6.6 PR #65 incelemesi (`T48` tarayıcı ajanı) ve commit dengesi notu (`Cuma_Commit_Dengesi_Notu_5Ara.md`, 5 Ara)
```text
AgentTrust PR #65'i incele (inceleyen benim). gh pr checkout 65; packages/nextjs içinde yarn vitest run, yarn check-types,
yarn next:lint --max-warnings=0, yarn next:build.
Bu PR her kullanıcının tarayıcısında bir ajan anahtarı üretip localStorage'da saklıyor ve executeBuyFor işlemini o anahtarla imzalıyor.
Özellikle bak:
1. Anahtar tarayıcıdan çıkıyor mu (fetch gövdeleri, /api/analyze, console, hata mesajları, ekrandaki metinler, URL)? Bunu kanıtlayan test var mı?
2. Hesap ya da ağ değişince döngü duruyor mu; A hesabının ajanı B hesabında kullanılabiliyor mu; bekleyen imza iptal ediliyor mu?
3. Ajan politikadaki ajanla eşleşmiyorsa ya da politika bitmişse işlem GÖNDERİLMİYOR mu?
4. Aynı anda iki tur çalışabiliyor mu; bileşen kapanınca döngü duruyor mu?
5. runner-core.ts, karar kuralları, sözleşme çağrıları ve yerel çalıştırıcı (yarn runner) DEĞİŞMEMİŞ mi?
6. Yalnızca Sepolia / yerel ağda mı çalışıyor; gaz çekme ve ajan silme akışı para kaybettirebilir mi?
7. README ve karttaki metinler dürüst mü (sekme kapanınca durur; ENS adı yok; anahtar yalnızca bu tarayıcıda)?
Sonuç: gh pr review 65 --approve ya da --request-changes -b "<kısa gerekçe>". Kod değiştirme. İşlem gönderme, imza atma.
```

### 6.7 T50 canlı site kontrolü, küçük hata düzeltmeleri ve prompt arşivi (`Cuma_T50_Canli_Test_ve_Promptlar_5Ara.md`, 5 Ara)
```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust). Scaffold-ETH 2 (Next.js, DaisyUI 5, Tailwind 4), Vitest, yarn 4.
Repodaki CLAUDE.md, AGENTS.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.
Dal: #64 main'e girdikten SONRA güncel origin/main'den t50-live-check.

AMAÇ: canlı site (https://agenttrust-psi.vercel.app) jüri denediğinde takılmasın.
A. Elle kontrol (kendi Sepolia test cüzdanıyla; işlem göndermeden):
   1. Connect Wallet ve yanlış ağ mesajı.
   2. Manual -> Analyze: canlı fiyat, üç oy, hata mesajları.
   3. Autonomous: cüzdan yok / politika yok / politika var; ENS çözümü (agent.agenttrust-demo.eth) ve boşluklu girdi hatası.
   4. History: boş durum ve liste.
   5. Mobil (390x844) ve açık/koyu tema kontrolü.
   Sonuçları tablo olarak rapora yaz; görmediğin şeyi "çalışıyor" yazma.
B. Bulduğun küçük hataları düzelt (en çok 3 commit, davranış/karar kuralları değişmez; Cost kartındaki ham TWAP adları T51'e ayrıldı):
   1. Ajan adı alanındaki baş/son boşlukları kırp (trim) ve içteki boşluk için net hata mesajı göster (+ test).
   2. Cüzdan/politika yokken ajan kimlik kartındaki "Not verified" rozeti yerine nötr bir ifade göster ("Connect a wallet to verify" / "Set a policy to verify"; doğrulama mantığına dokunma, + test).
C. docs/planning/prompts/cuma.md: 5 Aralık'ta AI aracına verdiğin promptları sona ekle. Var olanı silme; anahtar/RPC adresi içermediğini kontrol et.
Kontroller: yarn vitest run, yarn check-types, yarn next:lint --max-warnings=0. PR aç, inceleyen: YilmazD90.
```
