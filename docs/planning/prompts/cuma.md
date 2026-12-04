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
