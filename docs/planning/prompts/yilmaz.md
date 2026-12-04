# AI prompts: Yılmaz Doğan

AI tool: Codex (ChatGPT).

This file collects the prompts Yılmaz gave to the AI assistant during the event, copied
from the task reports they sent to the team lead (report name = task IDs from
[../TASKS.md](../TASKS.md)). Each report lists only the prompts that were new in that task.
The text is kept as written, in Turkish; most task prompts were drafted by the team lead and pasted
by the member, followed by the member's own short follow-ups. Secrets (keys, seed phrases, RPC URLs,
`.env` values) were never included; the reports were scanned before publishing.
Prompts from tasks before these reports and from later tasks are added as they are collected.

---

# Report T27

## 4. Ana promptlar

Aşağıdaki ek, bu çalışmada kullanılan başlıca ekip promptlarını ve Yılmaz’ın doğrudan yazdığı ana isteklerin örneklerini içerir. Hassas değer içeren satırlar veya bağlantılar varsa aktarılmadan önce maskelenir.

## Ek A — Yılmaz’ın doğrudan ilettiği ana istekler

- “bak yeggen şimdi yılmaz benim biliyondur ben ne yapcam falan çıkarsana”
- “kabul ettim sen çalışmaya başla”
- “ne diyorsa yap bana iş bırakma ,”
- “tamamdır şimdi buna senle birlikte ekstra ilgi çekici hackathonda jüri tarafından bize ekstra puan getirecek şeyler var mı diğer hackathonlara bak millet ne yapmış falan”
- “fiyat alarmı ve ekleyelim dediğim özelliği ben emircana atıcam o da kendi yapay zekasına atıp ekletecek bana onun için md dosyası yapar msın”
- “tamam bunuda bir md dosyası yapsana”
- “ne diyosa yap bana iş bırakma”

## Ek B — Emircan’ın ekip notlarından AI’a verilen promptlar

### Yilmaz2.md

````
Eline sağlık Yılmaz, 35 test geçmesi süper 👍
Ama zip gönderme, kodu sen kendin commit + push etmelisin. Sebebi:
- Jüri commit geçmişine bakıyor: kim yazdı, ne zaman, küçük adımlarla mı. Senin işin senin adınla görünmeli.
- "Tek büyük commit" ve kod taşıma şüphe çeker.
Yapılacak:
  git add packages/nextjs/lib/agents/market.ts <market testi>  → git commit -m "feat(agents): add market agent with tests"
  git add packages/nextjs/lib/agents/risk.ts  <risk testi>     → git commit -m "feat(agents): add risk agent with tests"
  git add packages/nextjs/lib/agents/cost.ts  <cost testi>     → git commit -m "feat(agents): add cost agent with tests"
  git push -u origin t06-agents → PR aç, kontrol eden: Emircan
(Testler tek dosyadaysa — agents.test.ts — ilk commit'e market kısmıyla ekle, sonrakilerde dosya güncellenir; sorun değil.)
Cost'taki yerel bigint hesabı T07 gelene kadar kalsın. Bu gece bir ara WSL kur, yarn chain için lazım.
````

### Yilmaz3.md

````
Bana elle adım tarif etme; aşağıdakileri SEN terminalde çalıştır ve sonuçları göster.
Çalışma klasörü: <local checkout>/agenttrust (dal: t06-agents)
Repo: github.com/emircanaydemir-commits/agenttrust

1) Kontrol:
   git status
   git branch --show-current            → t06-agents olmalı
   git log --format="%h %an <%ae> %s" origin/main..HEAD
   → 3 commit görünmeli (market / risk / cost). Yazar e-postası GitHub hesabım YilmazD90'a bağlı e-posta olmalı.
     Değilse DUR ve bana söyle (commit'leri yeniden yazma, tarihleri değiştirme).
   cd packages/nextjs ; yarn vitest run ; cd ../.. ; yarn next:check-types   → geçmeli

2) Gönder:
   git fetch origin
   git rebase origin/main   (sadece henüz push edilmediği için; çakışma olursa DUR ve bana söyle)
   git push -u origin t06-agents
   Kimlik doğrulama hatası olursa: gh auth status → giriş yoksa "gh auth login" çalıştır,
   ekrana çıkan kodu bana göster, ben tarayıcıda onaylayacağım. Şifre/token isteme.

3) PR aç:
   gh pr create --repo emircanaydemir-commits/agenttrust --base main --head t06-agents
     --title "T06: add Market, Risk and Cost agents with tests"
     --body "Market/Risk/Cost agents using shared lib/types and lib/constants. Cost keeps a local bigint price calc until T07 (TODO(T07)). Tests: <sayı> passed, check-types OK."
     --reviewer emircanaydemir-commits
   (gh yoksa: git push çıktısındaki "Create a pull request" linkini bana ver.)

4) Bana sadece şunu ver: 3 commit listesi, test sonucu, PR linki.
````

### Yilmaz4.md

````
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust). Repodaki CLAUDE.md, docs/ARCHITECTURE.md,
docs/SCOPE.md kurallarına uy. Bana elle adım tarif etme; komutları sen çalıştır.

Güncel durum:
- PR #5 (T06 ajanlar, 3 commit) açıldı ✅. Emircan T07'yi bitirince kontrol edecek; yorum gelirse aynı dalda düzelt.
- main'de: T01, T02, T03 (lib/types, lib/constants), T05 (PriceMath + vektörler).

GÖREV 1 — T10 · Arayüz analiz bölümü, SAHTE veriyle (kontrol eden: Emircan):
- git fetch origin && git checkout -b t10-ui-analysis origin/main
- Dosyalar (sadece bunlar, packages/nextjs): lib/mock/analysis-fixtures.ts, components/agenttrust/ConditionsForm.tsx,
  AgentCard.tsx, PricePanel.tsx, DecisionPanel.tsx, MarketWarning.tsx, app/page.tsx
- Tipler ~~/lib/types'tan (AnalysisResult, UserConditions, AgentResult...). Kopya tip yazma.
- fixtures: 4 sahte AnalysisResult → PROPOSED, PROPOSED + Market uyarısı, COST_VETO, RISK_VETO+COST_VETO (çift veto).
- ConditionsForm: kullanıcı ondalık girer (ör. 100 USDC, 3200 USDC/ETH), bileşen ham birime string çevirir
  (USDC 6 ondalık, fiyat X6); kayma %0–5 (0–500 BPS); risk low/medium/high. Tutarlarda number değil bigint/string.
- AgentCard: oy rozeti (YES/NO/ABSTAIN), metrikler, gerekçe (reasonFacts).
- PricePanel: "Market price" ve "Quoted buy price" AYRI etiketlerle.
- DecisionPanel + MarketWarning: Market NO/ABSTAIN ise onay kutusu; işaretlenmeden "Continue" kapalı. NO_TRADE'de Continue yok.
- Scaffold-ETH / daisyUI bileşenleriyle sade arayüz. yarn next:check-types + lint geçsin.
- Her parça bitince HEMEN commit: (1) fixtures (2) form (3) kartlar + fiyatlar (4) karar + uyarı → push → PR (kontrol: Emircan).
  4 senaryonun ekran görüntüsünü PR açıklamasına ekle.

GÖREV 2 — WSL kurulumu (bu gece, yarn chain için): PowerShell (yönetici) wsl --install → Ubuntu'da git, node 20+,
corepack enable, foundryup → repoyu ~/agenttrust'a "git clone --recurse-submodules" → yarn install → yarn chain → yarn deploy → yarn start.

Kurallar: .env commit yok; anahtar yazılmaz; commit tarihleriyle oynanmaz; main'e doğrudan push yok;
sadece görevdeki dosyalar. Bitince kısa özet: commit'ler, ekran görüntüleri, PR linki.
````

### Yilmaz5.md

````
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust). Repodaki CLAUDE.md, docs/ARCHITECTURE.md
(özellikle 7.4 Ajanlar), docs/SCOPE.md kurallarına uy. Bana elle adım tarif etme; komutları sen çalıştır.

Durum: Emircan PR #5'i (T06 ajanlar) inceledi. 57 test geçiyor, tip hatası yok, mantık mimariyle uyumlu 👍
Birleştirmeden önce 3 küçük düzeltme istiyor. T07 (lib/pricing/math.ts) artık main'de.

GÖREV 1 — PR #5 düzeltmeleri (dal: t06-agents, önce bunu yap, ~20 dk):
0) git fetch origin && git checkout t06-agents && git merge origin/main
   (MERGE kullan; rebase/amend/force push YAPMA. Çakışma olursa DUR ve bana söyle.)
1) lib/agents/cost.ts: yerel ceilDiv fonksiyonunu SİL. Yerine ortak modülü kullan:
   import { priceFloorMinOut, userApprovedMinOut, quotedUsdcPerEthX6 } from "~~/lib/pricing/math";
   - priceFloor = priceFloorMinOut(amountIn, maxPrice)
   - userApproved = userApprovedMinOut(quoteOut, maxSlippageBps)
   - Teklifteki fiyata körü körüne güvenme: expected = quotedUsdcPerEthX6(amountIn, quoteOut);
     quote.quotedUsdcPerEthX6 !== expected ise → vote "NO", reasonCode "INVALID_DATA".
   - math.ts fonksiyonları hata atabilir (PriceMathError). Ajanlar ASLA hata atmaz (mimari 7.4):
     hesapları try/catch içine al, hata olursa → "NO" + "INVALID_DATA".
   - Mevcut testler aynen geçmeli. __tests__/agents.test.ts'e 1 test ekle:
     quotedUsdcPerEthX6 quoteOut ile uyuşmuyorsa → INVALID_DATA.
   Commit: refactor(agents): use shared price math in cost agent
2) Biçim: cd packages/nextjs && yarn eslint --fix lib/agents __tests__/agents.test.ts
   (21 prettier uyarısı var, 0 uyarı kalmalı.)
   Commit: style(agents): apply prettier
3) Kontrol: cd packages/nextjs && yarn vitest run && yarn next:check-types → hepsi geçmeli. Sonra push.
   PR #5'e kısa yorum yaz: "Review fixes pushed: shared price math in cost agent, price consistency check, prettier."

GÖREV 2 — PR #8 teyidi (hâlâ bekliyor, 2 dk):
github.com/emircanaydemir-commits/agenttrust/pull/8 README'ye 'hackathon öncesi planlama' bildirimi ekliyor (ETHGlobal kuralı).
Sadece doğruysa PR'a şu yorumu yaz: "Confirmed: I wrote no project-specific code before Dec 3 20:00 TRT except the throwaway setup rehearsal."
20:00'den önce projeye özel kod/test/tasarım yazdıysan bunu açıkça yorum olarak yaz.

GÖREV 3 — T10: PR #10'u açtın ✅ Emircan inceleyecek; yorum gelirse aynı dalda düzelt. Şimdilik dokunma.

GÖREV 4 — T16 · Arayüz: onay ve sonuç bölümü, SAHTE veriyle (plan 4 Ara 11:00, erken başlıyorsun; kontrol eden: Cuma):
- git fetch origin && git checkout -b t16-ui-approval origin/main
- Dosyalar (sadece bunlar, packages/nextjs/components/agenttrust): ApprovalSummary.tsx, TxStatus.tsx, DecisionReceipt.tsx
  (+ gerekirse lib/mock/ altında YENİ bir fixture dosyası, ör. lib/mock/trade-fixtures.ts; T10'un dosyalarına dokunma)
- Tipler ~~/lib/types'tan (BuyParams, MinOuts, TradeResult, AnalysisResult...). Kopya tip yazma.
- ApprovalSummary: tutar, maks. fiyat, teklif, minimum WETH (3 değer: priceFloor, userApproved, effective), süre (deadline), ağ.
  Değerler YALNIZCA buyParams ve minOuts'tan okunur; ekranda HİÇBİR hesap yapılmaz (sadece biçimlendirme: 6/18 ondalık gösterim).
  Bu kural kritik: kullanıcıya gösterilen özet = imzalanan parametreler.
- TxStatus: gönderildi / onaylandı / reddedildi (revert) / kullanıcı reddetti durumları + işlem linki (blok gezgini).
- DecisionReceipt: koşullar, 3 oy, karar, gerekçe kodları, işlem linki.
- Sahte işlem gerçek gibi gösterilmez: mock veride "Simulated" etiketi görünsün.
- yarn next:check-types + lint geçsin. Tüm durumların ekran görüntüsü PR açıklamasına.
- Her parça bitince HEMEN commit: (1) feat(ui): add approval summary (2) feat(ui): add tx status (3) feat(ui): add decision receipt
  → push → PR (base: main, kontrol: Cuma).

GÖREV 5 — WSL kurulumu (yarn chain için, bu gece): PowerShell (yönetici) wsl --install → Ubuntu'da git, node 20+,
corepack enable, foundryup → repoyu ~/agenttrust'a "git clone --recurse-submodules" → yarn install → yarn chain → yarn deploy → yarn start.
Takılırsan DUR ve bana söyle.

SIRA: Görev 1 → 2 → 4 → 5.

Kurallar: .env commit yok; anahtar yazılmaz; commit tarihleriyle oynanmaz; main'e doğrudan push yok;
sadece görevdeki dosyalar.

RAPOR (bitince ya da takılınca, kısa):
YILMAZ RAPORU — <saat>
1. PR #5 düzeltmeleri: YAPILDI / YAPILMADI · commit'ler (hash + mesaj) · vitest sonucu
2. PR #8 onay yorumu: YAZILDI / YAZILMADI (neden)
3. T16: commit'ler · PR linki · ekran görüntüleri eklendi mi
4. WSL: kuruldu mu · yarn chain / deploy / start çalıştı mı
5. Takıldığım / Emircan'ın karar vermesi gerekenler
6. Sıradaki adımım

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- Raporu Markdown dosyası olarak MASAÜSTÜNE kaydet: AgentTrust_Rapor_Yilmaz_T16.md
  (Windows/WSL kullanıyorsan Windows masaüstüne yaz: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop
  — doğru klasörü sen bul, dosyanın tam yolunu bana söyle.)
- İçerik: yukarıdaki RAPOR şablonu, doldurulmuş hali + başlıkta tarih/saat (TRT).
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma. Tx/PR/commit linkleri yazılabilir.
- Dosya hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de; ben (kullanıcı) dosyayı WhatsApp'tan göndereceğim.
````

### Yilmaz6.md

````
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust). Repo WSL'de /home/yilmaz/agenttrust.
Repodaki CLAUDE.md, docs/ARCHITECTURE.md, docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

Emircan'dan raporuna cevap:
- PR #5 düzeltmeleri ✅ (ortak fiyat hesabı, fiyat tutarlılık kontrolü, try/catch, prettier). Onaylandı, Emircan birleştirecek.
- PR #12 (T16) → Cuma inceliyor. PR #10 (T10) → Emircan yarın sabah inceleyecek.
- WSL tamam ✅ yarn chain/deploy/start çalışıyor, süper.
- PR #8'deki logo açıklaman doğru ve önemliydi, teşekkürler. KARAR: 20:00 öncesi üretilen logo taslakları
  projede KULLANILMAYACAK (From Scratch kuralı: önceden hazırlanmış tasarım/varlık yok). Bildirime ekliyoruz.
  Logo gerekirse sonra 20:00 sonrası sıfırdan yapılır ve commit geçmişinde görünür. Şu an logo işi YOK.
- ROTA KARARI: Ethereum Sepolia · Uniswap v3 · USDC/WETH · fee 500. Test havuzu fiyatı ≈ 47.000 USDC/ETH, gerçek piyasa ≈ 1.600.
  PricePanel'de "Market price" (CoinGecko) ile "Quoted buy price (testnet pool)" AYRI etiketli kalmalı; bu ayrım demo için kritik.

GÖREV 1 — Logo taslaklarını kontrol et (2 dk):
- Repoda 20:00 öncesi logo dosyası/PNG/SVG olmadığını doğrula: git log --all --name-only | grep -i -E "logo|\.png|\.svg"
  Varsa (Scaffold-ETH'nin kendi dosyaları hariç) DUR ve bana söyle. Bu dosyaları hiçbir dala ekleme.

GÖREV 2 — PR #13'ü incele (Emircan, T09 karar motoru; kontrol eden sensin):
- gh pr checkout 13 (ya da git fetch origin && git checkout t09-decision-engine)
- Dosyalar: packages/nextjs/lib/decision/engine.ts, __tests__/decision-engine.test.ts
- Mimari 7.5 ile karşılaştır:
  * PROPOSED = Risk YES VE Cost YES. "3'te 2 YES" kuralı OLMAMALI.
  * Manuel: Market NO/ABSTAIN → PROPOSED + marketWarning true. Otonom: Market YES de şart (MARKET_REQUIRED).
  * dataIssues doluysa oylar ne olursa olsun NO_TRADE. Eksik/tekrarlı/bilinmeyen ajan → NO_TRADE.
  * Fonksiyon hata atmıyor, girdiyi değiştirmiyor.
- Testleri çalıştır: cd packages/nextjs && yarn vitest run __tests__/decision-engine.test.ts (26 test)
  27 kombinasyon: manuel 3 PROPOSED / 24 NO_TRADE, otonom 1 / 26.
- Kendi ajanlarınla (PR #5) birlikte mantıklı mı: ajanların döndürdüğü reasonCode'lar ile motorun ürettiği kodlar çakışmıyor mu?
- Uygunsa "Approve", değilse somut yorumla "Request changes".

Sonra: bu gecelik bu kadar. Yarın planın: T19 işlem durum makinesi (useTradeFlow) ve T17 README iskeleti — Emircan sabah iletecek.

Kurallar: .env commit yok; anahtar yazılmaz; commit tarihleriyle oynanmaz; rebase/amend/force push yok;
main'e doğrudan push yok; sadece görevdeki dosyalar.

RAPOR (bitince, kısa):
YILMAZ RAPORU — <saat>
1. Logo kontrolü: repoda 20:00 öncesi logo dosyası VAR / YOK
2. PR #13 incelemesi: Approve / Request changes (ne)
3. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- Raporu MASAÜSTÜNE kaydet: AgentTrust_Rapor_Yilmaz_Review.md
  (WSL kullanıyorsan Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
````

### Yilmaz7.md

````
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust). Repo WSL'de /home/yilmaz/agenttrust.
Repodaki CLAUDE.md, docs/ARCHITECTURE.md, docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

Emircan'dan raporuna cevap:
- PR #5 düzeltmeleri ✅ (ortak fiyat hesabı, fiyat tutarlılık kontrolü, try/catch, prettier). Onaylandı, Emircan birleştirecek.
- PR #12 (T16) → Cuma inceliyor. PR #10 (T10) → Emircan inceledi, Görev 3'e bak. PR #5 ve PR #8 main'e birleşti ✅
- WSL tamam ✅ yarn chain/deploy/start çalışıyor, süper.
- PR #8'deki logo açıklaman doğru ve önemliydi, teşekkürler. KARAR: 20:00 öncesi üretilen logo taslakları
  projede KULLANILMAYACAK (From Scratch kuralı: önceden hazırlanmış tasarım/varlık yok). Bildirime ekliyoruz.
  Logo gerekirse sonra 20:00 sonrası sıfırdan yapılır ve commit geçmişinde görünür. Şu an logo işi YOK.
- ROTA KARARI: Ethereum Sepolia · Uniswap v3 · USDC/WETH · fee 500. Test havuzu fiyatı ≈ 47.000 USDC/ETH, gerçek piyasa ≈ 1.600.
  PricePanel'de "Market price" (CoinGecko) ile "Quoted buy price (testnet pool)" AYRI etiketli kalmalı; bu ayrım demo için kritik.

GÖREV 1 — Logo taslaklarını kontrol et (2 dk):
- Repoda 20:00 öncesi logo dosyası/PNG/SVG olmadığını doğrula: git log --all --name-only | grep -i -E "logo|\.png|\.svg"
  Varsa (Scaffold-ETH'nin kendi dosyaları hariç) DUR ve bana söyle. Bu dosyaları hiçbir dala ekleme.

GÖREV 2 — PR #13'ü incele (Emircan, T09 karar motoru; kontrol eden sensin):
- gh pr checkout 13 (ya da git fetch origin && git checkout t09-decision-engine)
- Dosyalar: packages/nextjs/lib/decision/engine.ts, __tests__/decision-engine.test.ts
- Mimari 7.5 ile karşılaştır:
  * PROPOSED = Risk YES VE Cost YES. "3'te 2 YES" kuralı OLMAMALI.
  * Manuel: Market NO/ABSTAIN → PROPOSED + marketWarning true. Otonom: Market YES de şart (MARKET_REQUIRED).
  * dataIssues doluysa oylar ne olursa olsun NO_TRADE. Eksik/tekrarlı/bilinmeyen ajan → NO_TRADE.
  * Fonksiyon hata atmıyor, girdiyi değiştirmiyor.
- Testleri çalıştır: cd packages/nextjs && yarn vitest run __tests__/decision-engine.test.ts (26 test)
  27 kombinasyon: manuel 3 PROPOSED / 24 NO_TRADE, otonom 1 / 26.
- Kendi ajanlarınla (PR #5) birlikte mantıklı mı: ajanların döndürdüğü reasonCode'lar ile motorun ürettiği kodlar çakışmıyor mu?
- Uygunsa "Approve", değilse somut yorumla "Request changes".

GÖREV 3 — PR #10 (T10) inceleme düzeltmeleri (dal: t10-ui-analysis):
Emircan'ın incelemesi: tip/lint/58 test geçiyor, 4 senaryo ve uyarı onayı doğru çalışıyor, iyi iş 👍 Birleştirmeden önce 3 küçük düzeltme:
0) git fetch origin && git checkout t10-ui-analysis && git merge origin/main   (MERGE; rebase/force push YOK; çakışmada DUR)
1) lib/mock/analysis-fixtures.ts: yerel ceilDiv'i ve elle yazılmış minOut formüllerini SİL. Ortak modülü kullan:
   import { computeMinOuts, quotedUsdcPerEthX6 } from "~~/lib/pricing/math";  (formüller tek yerde kalmalı, kontratla birebir)
   minOuts = computeMinOuts(amount, maxPrice, quoteOut, maxSlippageBps); quotedPrice = quotedUsdcPerEthX6(amount, quoteOut).
   Commit: refactor(ui): use shared price math in analysis fixtures
2) AgentCard metrik etiketleri: gerçek ajanlar (main'deki lib/agents/*.ts) metrics anahtarlarını şöyle döndürüyor:
   market: limitBps, change24hBps · risk: limitBps, range24hBps · cost: maxUsdcPerEthX6, quotedUsdcPerEthX6, quoteOutWethWei,
   priceFloorMinOutWethWei, userApprovedMinOutWethWei.
   AgentCard'a bu anahtarlar için okunur etiket haritası ekle (ör. change24hBps → "24h change (BPS)"); bilinmeyen anahtar olduğu gibi kalsın.
   Fixtures'taki metrics anahtarlarını da AYNI gerçek anahtarlara çevir (ekranda aynı görünür, gerçek veri gelince bozulmaz).
   Commit: feat(ui): label real agent metric keys
3) PricePanel: rota kararı yüzünden etiketi netleştir: "Quoted buy price (Uniswap testnet pool)" ve altına küçük not:
   "Testnet pool prices can differ a lot from the market price." (piyasa fiyatı etiketi "Market price (CoinGecko)" olsun;
   mock veride "(simulated)" eki kalsın / source alanına göre göster).
   Commit: feat(ui): clarify market vs testnet quote labels
4) Kontrol: yarn next:check-types, lint, yarn vitest run → geçmeli. Push. PR #10'a yorum: "Review fixes pushed: shared price math, real metric keys, price labels."
NOT: decision nesnesi fixtures'ta elle kuruluyor; PR #13 (karar motoru) birleşince decide() ile kurulacak — bu ŞİMDİ yapılmaz.

SIRA: önceki mesajdaki Görev 1-2'yi yaptıysan atla → Görev 3.

Sonra: bu gecelik bu kadar. Yarın planın: T19 işlem durum makinesi (useTradeFlow) ve T17 README iskeleti — Emircan sabah iletecek.

Kurallar: .env commit yok; anahtar yazılmaz; commit tarihleriyle oynanmaz; rebase/amend/force push yok;
main'e doğrudan push yok; sadece görevdeki dosyalar.

RAPOR (bitince, kısa):
YILMAZ RAPORU — <saat>
1. Logo kontrolü: repoda 20:00 öncesi logo dosyası VAR / YOK
2. PR #13 incelemesi: Approve / Request changes (ne)
3. PR #10 düzeltmeleri: commit'ler (hash + mesaj) · test/tip/lint sonucu
4. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- Raporu MASAÜSTÜNE kaydet: AgentTrust_Rapor_Yilmaz_Review.md
  (WSL kullanıyorsan Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
````

### Yilmaz8.md

````
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust). Repo WSL'de /home/yilmaz/agenttrust.
Repodaki CLAUDE.md, docs/ARCHITECTURE.md, docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

Emircan'dan raporuna cevap:
- PR #5 düzeltmeleri ✅ (ortak fiyat hesabı, fiyat tutarlılık kontrolü, try/catch, prettier). Onaylandı, Emircan birleştirecek.
- PR #12 (T16) → Cuma APPROVE verdi ✅, Emircan birleştiriyor. PR #10 (T10) → Emircan inceledi, Görev 3'e bak. PR #5 ve PR #8 main'e birleşti ✅
- WSL tamam ✅ yarn chain/deploy/start çalışıyor, süper.
- PR #8'deki logo açıklaman doğru ve önemliydi, teşekkürler. KARAR: 20:00 öncesi üretilen logo taslakları
  projede KULLANILMAYACAK (From Scratch kuralı: önceden hazırlanmış tasarım/varlık yok). Bildirime ekliyoruz.
  Logo gerekirse sonra 20:00 sonrası sıfırdan yapılır ve commit geçmişinde görünür. Şu an logo işi YOK.
- ROTA KARARI: Ethereum Sepolia · Uniswap v3 · USDC/WETH · fee 500. Test havuzu fiyatı ≈ 47.000 USDC/ETH, gerçek piyasa ≈ 1.600.
  PricePanel'de "Market price" (CoinGecko) ile "Quoted buy price (testnet pool)" AYRI etiketli kalmalı; bu ayrım demo için kritik.

GÖREV 1-2 — TAMAM ✅ Logo kontrolü temiz. PR #13 incelemen haklıydı: Emircan düzeltti
(commit "fix(decision): reject malformed dataIssues as INVALID_DATA"): dataIssues içinde "OK", veri sorunu olmayan bir kod
(ör. RISK_VETO) ya da dizi olmayan değer → NO_TRADE + INVALID_DATA; testler buna göre güncellendi (27 test).
→ PR #13 yeni commit'i görünce TEKRAR incele: gh pr checkout 13 && cd packages/nextjs && yarn vitest run __tests__/decision-engine.test.ts
  Uygunsa "Approve" ver (Request changes'ı kapatır).

GÖREV 3 — PR #10 (T10) inceleme düzeltmeleri (dal: t10-ui-analysis):
Emircan'ın incelemesi: tip/lint/58 test geçiyor, 4 senaryo ve uyarı onayı doğru çalışıyor, iyi iş 👍 Birleştirmeden önce 3 küçük düzeltme:
0) git fetch origin && git checkout t10-ui-analysis && git merge origin/main   (MERGE; rebase/force push YOK; çakışmada DUR)
1) lib/mock/analysis-fixtures.ts: yerel ceilDiv'i ve elle yazılmış minOut formüllerini SİL. Ortak modülü kullan:
   import { computeMinOuts, quotedUsdcPerEthX6 } from "~~/lib/pricing/math";  (formüller tek yerde kalmalı, kontratla birebir)
   minOuts = computeMinOuts(amount, maxPrice, quoteOut, maxSlippageBps); quotedPrice = quotedUsdcPerEthX6(amount, quoteOut).
   Commit: refactor(ui): use shared price math in analysis fixtures
2) AgentCard metrik etiketleri: gerçek ajanlar (main'deki lib/agents/*.ts) metrics anahtarlarını şöyle döndürüyor:
   market: limitBps, change24hBps · risk: limitBps, range24hBps · cost: maxUsdcPerEthX6, quotedUsdcPerEthX6, quoteOutWethWei,
   priceFloorMinOutWethWei, userApprovedMinOutWethWei.
   AgentCard'a bu anahtarlar için okunur etiket haritası ekle (ör. change24hBps → "24h change (BPS)"); bilinmeyen anahtar olduğu gibi kalsın.
   Fixtures'taki metrics anahtarlarını da AYNI gerçek anahtarlara çevir (ekranda aynı görünür, gerçek veri gelince bozulmaz).
   Commit: feat(ui): label real agent metric keys
3) PricePanel: rota kararı yüzünden etiketi netleştir: "Quoted buy price (Uniswap testnet pool)" ve altına küçük not:
   "Testnet pool prices can differ a lot from the market price." (piyasa fiyatı etiketi "Market price (CoinGecko)" olsun;
   mock veride "(simulated)" eki kalsın / source alanına göre göster).
   Commit: feat(ui): clarify market vs testnet quote labels
4) Kontrol: yarn next:check-types, lint, yarn vitest run → geçmeli. Push. PR #10'a yorum: "Review fixes pushed: shared price math, real metric keys, price labels."
NOT: decision nesnesi fixtures'ta elle kuruluyor; PR #13 (karar motoru) birleşince decide() ile kurulacak — bu ŞİMDİ yapılmaz.

SIRA: PR #13 yeniden inceleme → Görev 3 (PR #10 düzeltmeleri).

Sonra: bu gecelik bu kadar. Yarın planın: T19 işlem durum makinesi (useTradeFlow) ve T17 README iskeleti — Emircan sabah iletecek.

Kurallar: .env commit yok; anahtar yazılmaz; commit tarihleriyle oynanmaz; rebase/amend/force push yok;
main'e doğrudan push yok; sadece görevdeki dosyalar.

RAPOR (bitince, kısa):
YILMAZ RAPORU — <saat>
1. PR #13 yeniden inceleme: Approve / Request changes (ne)
2. —
3. PR #10 düzeltmeleri: commit'ler (hash + mesaj) · test/tip/lint sonucu
4. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- Raporu MASAÜSTÜNE kaydet: AgentTrust_Rapor_Yilmaz_Gece.md
  (WSL kullanıyorsan Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
````

### Yilmaz10.md

````
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust). Repo WSL'de /home/yilmaz/agenttrust.
Repodaki CLAUDE.md, docs/ARCHITECTURE.md (özellikle 8.2 Durum makinesi, 8.3 imza öncesi kontroller), docs/SCOPE.md kurallarına uy.

Durum: PR #10, #12, #13 (senin incelemen ✅), #14 main'e birleşti. Plan önde; yarının görevine şimdi başlıyorsun.

GÖREV — T19 · İşlem durum makinesi (plan 4 Ara 09:00, erken başlıyorsun; kontrol eden: Cuma):
- git fetch origin && git checkout -b t19-trade-flow origin/main
- Dosyalar (SADECE bunlar, packages/nextjs): lib/trade-flow/reducer.ts, hooks/agenttrust/useTradeFlow.ts, __tests__/trade-flow.test.ts
- Mimari 8.2 durumları: IDLE, ANALYZING, NO_TRADE, PROPOSED, APPROVAL_REQUIRED, REVALIDATING, AWAITING_SIGNATURE,
  USER_REJECTED, SUBMITTED, CONFIRMED, CONTRACT_REVERTED, QUOTE_EXPIRED.
- 1) reducer.ts: SAF fonksiyon tradeFlowReducer(state, event) → state. Ağ/zaman/React YOK; zaman event içinde gelir (now).
     Tipler ~~/lib/types'tan (AnalysisResult, TradeResult...). State en az: status, analysis (AnalysisResult | null),
     requestId (yeniden analizde KORUNUR), marketWarningAcknowledged, txHash, error.
     Örnek olaylar: ANALYZE_REQUESTED, ANALYSIS_SUCCEEDED(result), ANALYSIS_FAILED, MARKET_WARNING_ACKNOWLEDGED,
     CONTINUE(allowanceEnough: boolean), APPROVAL_CONFIRMED, REVALIDATION_OK, REVALIDATION_NEEDS_REANALYSIS,
     SIGNATURE_REJECTED, TX_SUBMITTED(hash), TX_CONFIRMED(result), TX_REVERTED(reason), TICK(now), RESET.
   Kurallar:
     * ANALYSIS_SUCCEEDED: decision NO_TRADE → NO_TRADE (son durum); PROPOSED → PROPOSED.
     * PROPOSED + marketWarning=true iken onay gelmeden CONTINUE YOK SAYILIR (durum değişmez).
     * CONTINUE: izin yetersiz → APPROVAL_REQUIRED; yeterli → REVALIDATING. APPROVAL_CONFIRMED → REVALIDATING.
     * REVALIDATION_NEEDS_REANALYSIS → ANALYZING (requestId aynı kalır).
     * Yeni bir ANALYSIS_SUCCEEDED geldiğinde marketWarningAcknowledged FALSE'a sıfırlanır (uyarı varsa kullanıcı YENİDEN onaylar).
     * TICK(now): now >= analysis.validUntilUnixSeconds ve durum PROPOSED/APPROVAL_REQUIRED/REVALIDATING/AWAITING_SIGNATURE ise
       → QUOTE_EXPIRED. SUBMITTED ve sonrası süreden ETKİLENMEZ (işlem zincire gitti).
     * QUOTE_EXPIRED → (ANALYZE_REQUESTED ile) ANALYZING.
     * SIGNATURE_REJECTED → USER_REJECTED; TX_SUBMITTED → SUBMITTED; TX_CONFIRMED → CONFIRMED; TX_REVERTED → CONTRACT_REVERTED.
     * Geçersiz geçişlerde durum DEĞİŞMEZ (hata atma). Şüphede işlem önerilmez.
   Commit: feat(trade-flow): add pure trade flow reducer
- 2) __tests__/trade-flow.test.ts: her geçiş + özellikle QUOTE_EXPIRED (sınır: now == validUntil), USER_REJECTED,
     yeniden analizde Market uyarı onayının sıfırlanması, requestId korunması, marketWarning onaysız CONTINUE'nun reddi,
     SUBMITTED'tan sonra TICK'in etkisizliği, geçersiz geçişlerde durumun değişmemesi.
   Commit: test(trade-flow): cover transitions, expiry and warning reset
- 3) hooks/agenttrust/useTradeFlow.ts: useReducer ile reducer'ı sarar; 1 sn'lik TICK (setInterval, temizleniyor).
     Ağ çağrısı YAPMAZ (onlar T18/T21'de bağlanacak); sadece state + dispatch döner.
   Commit: feat(trade-flow): add useTradeFlow hook
- Kontrol: yarn vitest run, yarn next:check-types, lint geçmeli → push → PR (base: main, kontrol: Cuma).

Sonra (vakit kalırsa) — T17 README iskeleti AYRI dalda (t17-readme-skeleton), SADECE README.md:
  Mevcut içeriği (Built on Scaffold-ETH 2 notu, Pre-hackathon disclosure, Team) SİLMEDEN şu başlıkları ekle/düzenle:
  What it does · How it works · Architecture · Deployed contracts · Uniswap integration · Run locally · Team.
  İçerik şimdilik kısa TODO notları olabilir; uydurma adres/link YAZMA. Commit: docs(readme): add section skeleton → PR (kontrol: Emircan).

Kurallar: .env commit yok; anahtar yazılmaz; commit tarihleriyle oynanmaz; rebase/amend/force push yok; main'e doğrudan push yok;
sadece görevdeki dosyalar. Yorulursan dur; yarım iş commit'lenmiş ve push edilmiş olsun.

RAPOR (bitince ya da durunca, kısa):
YILMAZ RAPORU — <saat>
1. T19: commit'ler (hash + mesaj) · test sayısı · PR linki
2. T17: yapıldı / yapılmadı · PR linki
3. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- MASAÜSTÜNE kaydet: AgentTrust_Rapor_Yilmaz_T19.md
  (WSL ise Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
````

### Yilmaz11.md

````
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust), repo Windows/WSL çalışma kopyasında.
Repodaki CLAUDE.md, docs/ARCHITECTURE.md, docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

Durum:
- T17 README iskeleti (PR #17): incelendi, sorun yok. Node 22.13 doğru, yarn deploy'un yerelde DeployLocal'ı
  çalıştırdığı doğru. Emircan birleştirecek.
- T19 (PR #16): Cuma inceliyor. Yorum gelirse aynı dalda yeni commit ile düzelt (amend/rebase YOK).
- T04 bitti: Sepolia'da gerçek Uniswap takası yapıldı (PR #19). 5 USDC → 105629651493323 wei WETH,
  QuoterV2 teklifiyle birebir aynı.

GÖREV 1 — PR #19 (T04, Uniswap doğrudan takas) incelemesi (kontrol eden: sen):
- gh pr checkout 19 (ya da git fetch && git checkout t04-uniswap-direct)
- Oku: docs/UNISWAP_NOTES.md, FEEDBACK.md, docs/scripts/t04-direct-swap.sh, packages/nextjs/lib/uniswap/config.ts, .env.example
- Kontrol listesi:
  · Etherscan linklerini aç (PR açıklamasında): iki işlem de "Success" mı, from = 0x1CBA7…0666a mı,
    takas To = SwapRouter02 0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E mi?
  · config.ts'teki adresler UNISWAP_NOTES'taki adres tablosuyla aynı mı?
  · Diff'te sır var mı: private key, seed, RPC URL içinde API anahtarı, .env içeriği? (Olmamalı.)
  · Script: imza yalnızca --browser ile mi; private key / --account / keystore kullanımı var mı? (Olmamalı.)
  · UNISWAP_NOTES Türkçe/İngilizce karışık; anlaşılmayan ya da tutarsız yer var mı?
- Sonucu yaz: gh pr review 19 --approve -b "..." ya da --comment -b "...". Birleştirme Emircan'da.
- Kod değiştirme; sadece inceleme.

GÖREV 2 — README'ye gerçek takas bilgisi (PR #17 main'e girdikten SONRA; girmediyse bekle, raporda yaz):
- git fetch origin && git checkout -b t17b-readme-uniswap origin/main
- README "Uniswap integration" bölümüne ekle (yalnızca README.md):
  · Rota: Ethereum Sepolia · Uniswap v3 · USDC/WETH · fee 500 · SwapRouter02 exactInputSingle, fiyat QuoterV2'den.
  · Adresler için docs/UNISWAP_NOTES.md'ye link (adresleri elle kopyalama; tek kaynak orası).
  · Örnek doğrudan takas: PR #19'daki iki Etherscan linki (approve + swap).
  · Kısa not: "The Sepolia test pool prices ETH at ≈47k USDC; this is a testnet value, not the market price."
  · "_Links to the exact contracts and lines of code will be added here._" satırı kalsın (TradeVault deploy sonrası dolacak).
- Commit: docs(readme): add Uniswap route and sample Sepolia swap → push → PR (base: main, kontrol: Emircan).

Kurallar: .env commit yok; anahtar/seed yazılmaz; commit tarihleriyle oynanmaz; rebase/amend/force push yok;
main'e doğrudan push yok; sadece görevdeki dosyalar. Yorulursan dur; yarım iş commit'lenip push edilsin.

RAPOR (bitince ya da durunca, kısa):
YILMAZ RAPORU — <saat>
1. PR #19 incelemesi: approve / yorum · bulunanlar
2. README Uniswap bölümü: yapıldı mı · commit + PR linki (ya da "PR #17 bekleniyor")
3. PR #16'ya gelen yorumlar ve düzeltmeler (varsa)
4. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- MASAÜSTÜNE kaydet: AgentTrust_Rapor_Yilmaz_Inceleme.md
  (Windows/WSL ise Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
````

### Yilmaz12.md

````
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust).
Repodaki CLAUDE.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

Durum:
- #19 ve #20 birleşti, teşekkürler.
- TradeVault Sepolia'da (0xe33684C72188C0FFBc200E8a26e1bd9Fee2c69A1); kasa üzerinden gerçek takas yapıldı.
- /api/analyze canlı veriyle çalışıyor: CoinGecko + Uniswap QuoterV2.
  Bugünkü gerçek 24 saatlik aralık %11,36. Bu yüzden "medium" profil RISK_VETO veriyor, "high" profil PROPOSED.
- KARAR: otonom modu bugün yetiştiriyoruz. T27 (otonom politika ekranı) öne alındı, video senaryosu (T23) sonra gelecek.

GÖREV 1: İncelemeler. Her biri için gh pr checkout <no>, sonra `cd packages/nextjs && yarn vitest run && yarn check-types`.
(a) PR #22 (T11: Uniswap QuoterV2 teklif adaptörü). Kontrol listesi:
    · Rota resmi adreslerle mi kontrol ediliyor?
    · Teklif 90 saniyede mi doluyor?
    · Hata kodları QUOTE_UNAVAILABLE ve INVALID_DATA mı?
    · Mock teklifte tokenIn sıfır adres mi?
(b) PR #23 (T14: /api/analyze + şablon açıklamalar). #22'nin üstüne kurulu; #22 birleşince sadece T14 commit'leri görünür. Kontrol listesi:
    · Geçersiz girdi 400 mü dönüyor, başka hiçbir durumda 400 var mı?
    · Veri sorunları NO_TRADE mi oluyor, hiç çökme var mı?
    · Karar yalnızca engine.decide'da mı veriliyor?
    · Deadline teklif süresini aşmıyor mu?
    · Açıklama metni yatırım tavsiyesi gibi okunuyor mu?
(c) PR #24 (README'ye "Use of AI tools" bölümü, Uniswap kod satırı linkleri, docs/planning/).
    · README'deki İngilizce metni oku ve düzelt.
    · Linkler açılıyor mu?
- Her biri için: gh pr review <no> --approve veya --request-changes -b "...". Birleştirmeyi Emircan yapacak.

GÖREV 2: T27, otonom politika ekranı. Yeni dal: t27-autonomous-policy (main'den).
- Dosyalar: packages/nextjs/app/autonomous/page.tsx, packages/nextjs/components/agenttrust/autonomous/PolicyForm.tsx.
- Politika formu: ajan adresi, son geçerlilik, işlem başı limit, günlük limit, en yüksek fiyat, kayma sınırı.
- Akış iki imzadan oluşuyor: (1) toplam bütçe kadar USDC approve, (2) setAgentPolicy.
- REVOKE düğmesi her zaman görünür olmalı.
- Cuma T25'i (kontrat fonksiyonları) yazıyor. O bitene kadar arayüzü ITradeVault.sol'deki imzalara göre yaz
  ve yerel zincirde dene. Arayüzü değiştirme, KİLİTLİ.
- Test: politika ayarlanır → zincirden okunur → iptal edilir.
- Commit'ler: (1) form, (2) imzalar, (3) revoke. Bitince PR aç, inceleyen Çeçen.

GÖREV 3 (bilgi; T23 için, şimdi değil): ETHGlobal video kuralları. Senaryoyu bunlara göre yazacağız:
- Süre 2 ile 4 dakika arası. Daha kısası da daha uzunu da yüklenmiyor.
- Çözünürlük en az 720p.
- Hızlandırma yok. Bekleme anları kesilebilir.
- AI seslendirme ve TTS yok; bir ekip üyesi kendi sesiyle anlatır.
- Telefonla çekim yok; müzik + ekran yazısıyla anlatım yok.
- Giriş en fazla 20 saniye; slaytlarda en fazla 4 madde.
- Finalist olursak canlı sunum 4 dk demo + 3 dk soru-cevap.

Kurallar:
- .env commit yok; anahtar ya da seed yazılmaz.
- Commit tarihleriyle oynanmaz; rebase, amend ve force push yok.
- main'e doğrudan push yok; yalnızca görevdeki dosyalara dokunulur.
- Sık ve küçük commit.

ETHGLOBAL KURALI (AI kullanımı): Hackathon, AI'ın nerede ve nasıl kullanıldığının açıkça yazılmasını,
kullanılan promptların da repoya konmasını istiyor. Bunu rapora ekle (aşağıda).

RAPOR (bitince ya da durunca, kısa):
YILMAZ RAPORU İnceleme+T27 — <saat>
1. İncelemeler: #22 / #23 / #24 → approve / değişiklik istendi · bulunanlar
2. T27: dal, commit'ler (hash + mesaj), yerel deneme sonucu, PR numarası
3. AI kullanımı: hangi AI aracını kullandın ve hangi görevlerde veya dosyalarda (T06, T10, T16, T19, T17b, T27 vb.)
4. Promptların: bu hackathonda AI aracına verdiğin ana promptları (Emircan'ın gönderdikleri ve
   kendi yazdıkların) olduğu gibi ekle. Gizli bilgi varsa çıkar.
5. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- MASAÜSTÜNE kaydet: AgentTrust_Rapor_Yilmaz_T27.md
  (Windows/WSL ise Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
````

---

# Report T23

## 4. Bu görevdeki yeni AI promptları

Yılmaz’ın isteği: “ne diyosa yap bana iş bırakma”

Aşağıda yalnızca bu turda iletilen Yilmaz13.md ekip promptu yer alıyor.

## Ek — Yilmaz13.md

````
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust).
Repodaki CLAUDE.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

Raporuna cevap:
- #22 onayın için teşekkürler, Emircan birleştirecek.
- #23'teki bulgun doğru (rota yapılandırma hatası 500 dönüyordu). Emircan düzeltip regresyon testi ekleyecek, sonra senden tekrar inceleme isteyecek.
- #24 önerilerin uygulanacak: İngilizce düzeltmeler, senin satırın (Codex/ChatGPT; ImageGen yalnızca kullanılmayan logo taslaklarında)
  ve prompt kapsamı. Üç kişinin promptları docs/planning/prompts/ altına ekleniyor.
- T27 (PR #27) çok iyi. Çeçen inceliyor. Birleşince Çeçen'in RunnerStatus ve ActivityLog bileşenleri senin sayfana bağlanacak.

GÖREV 1: Değişiklik istediğin PR'lara Emircan yeni commit atınca tekrar bak ve uygunsa onayla. PR'lar #23 ve #24.

GÖREV 2: T23, İngilizce video senaryosu ve README içeriği. Yeni dal: t23-demo-script (main'den).
- Dosyalar: docs/DEMO.md (yalnızca Scene 1, Scene 2 ve en üste "Video script" bölümü) ve README.md (What it does, How it works).
  Scene 3'e dokunma (Cuma'nın), Scene 4'ü Cuma yazıyor.
- Video kuralları (ETHGlobal, kesin):
  · Süre 2:00 ile 4:00 arası; hedef ~3:30.
  · Hızlandırma yok; bekleme anları kesilebilir.
  · AI seslendirme ve TTS yok; bir ekip üyesi kendi sesiyle anlatır.
  · Telefonla çekim yok; ekran kaydı, en az 720p.
  · Giriş en fazla 20 saniye; slaytlarda en fazla 4 madde.
- Senaryo, saniye saniye tablo olarak:
  1. 0:00–0:20 Problem: AI trading ajanlarına neden güvenilmez?
  2. Ana ekran: koşullar → Analyze → üç ajanın oyları → karar.
     Market price (CoinGecko) ile Uniswap test havuzu fiyatının (≈47.000 USDC/ETH) farkı AÇIKÇA söylenmeli: "this is a testnet pool price".
  3. Sahne 2: Cost veto → hiç işlem gönderilmez.
  4. Sahne 1: PROPOSED → approve → imza → Etherscan'de işlem.
  5. Sahne 3: kontrat koruması (Foundry testi; "executed as a deterministic test" etiketi).
  6. Otonom mod: politika + ajanın işlemi + revoke (Scene 4'e atıf).
  7. Kapanış: neden güvenli (zincir üzerindeki sınırlar), Uniswap v3 entegrasyonu.
- Demo için koşullar ayarlanırsa (ör. "high" risk profili) bunu senaryoda söyle. Bugünkü gerçek veride medium profil bazen RISK_VETO veriyor.
- README "What it does" ve "How it works" bölümlerini güncel duruma göre yaz: canlı analiz, Sepolia, TradeVault, otonom mod.
  Uydurma adres veya link yazma; adresler README'de zaten var.
- Commit'ler: (1) docs(demo): add video script, (2) docs(readme): update what it does and how it works. PR aç, inceleyen Cuma.

GÖREV 3 (kısa): Kim seslendirecek? İngilizcesi en rahat olan kişi. Rapora yaz, gerekirse grupta konuşun.

Kurallar:
- .env commit yok; anahtar ya da seed yazılmaz.
- Commit tarihleriyle oynanmaz; rebase, amend ve force push yok.
- main'e doğrudan push yok; yalnızca görevdeki dosyalara dokunulur.
- Sık ve küçük commit.

RAPOR (bitince ya da durunca, kısa):
YILMAZ RAPORU T23 — <saat>
1. #23 / #24 tekrar inceleme: approve / değişiklik istendi
2. T23: dal, commit'ler (hash + mesaj), PR numarası, senaryonun toplam süresi
3. Seslendirme kimde
4. Bu görevde AI aracına verdiğin yeni promptlar (önceki raporda olanları tekrar yazma)
5. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- MASAÜSTÜNE kaydet: AgentTrust_Rapor_Yilmaz_T23.md
  (Windows/WSL ise Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
````

---

# Report T27b

## 4. Yeni AI promptu

Yılmaz: “ne diyosa yap bana iş bırakma”

## Ek — Yilmaz14.md ekip promptu

````
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust).
Repodaki CLAUDE.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

Raporuna cevap:
- T23 (PR #29) için teşekkürler; Cuma inceliyor. Seslendirmeyi sen yapıyorsun; kısa bir prova kaydı al.
- #23 ve #24'e henüz yeni commit gelmediği için yeniden inceleme yapmaman doğruydu.
- #27 (T27) Çeçen'den onay aldı; Emircan birleştiriyor. Çeçen'in iki önerisini sen uygulayacaksın (Görev 2).

GÖREV 1: PR #23 yeniden inceleme. Emircan düzeltmeyi push edince (yeni commit'ler gelince) bak:
- Rota yapılandırma hatası (yanlış POOL_FEE / adres) artık 200 NO_TRADE + QUOTE_UNAVAILABLE mi veriyor?
- Gerçek iç hata hâlâ 500 mü? Yeni test: packages/nextjs/__tests__/analyze-route.test.ts.
- Çalıştır: cd packages/nextjs && yarn vitest run && yarn check-types. Uygunsa gh pr review 23 --approve.
- #24 için Emircan ayrıca haber verecek.

GÖREV 2: T27b, politika ekranı düzeltmeleri. #27 main'e birleşince yeni dal: t27b-policy-fixes (main'den). İnceleyen: Çeçen.
- (a) Approve'dan hemen sonraki allowance okuması bir blok geride kalabilir: okumayı makbuzun blockNumber'ı ile yap
  ya da değer bütçeye eşit olana kadar kısa süre yeniden dene. Sonsuz döngü yok; zaman aşımında açık bir mesaj.
- (b) Uyarı metni (İngilizce, kısa): manuel moddaki approve aynı USDC iznini kullanır ve otonom bütçeyi değiştirebilir.
- Sınırsız approve yok; mevcut testler bozulmasın, (a) için test ekle.
- Çeçen aynı sayfaya RunnerStatus/ActivityLog bağlayacak; çakışırsa merge ile çöz (rebase yok).
- Kontrol: yarn vitest run && yarn check-types && yarn next:lint.
- Commit'ler: (1) fix(autonomous): read allowance at the approval block, (2) feat(autonomous): warn that manual approve shares the allowance.
  PR (inceleyen Çeçen).

GÖREV 3: Video provası. docs/DEMO.md'deki senaryoyu yüksek sesle oku ve süreyi tut (hedef ~3:30, en fazla 4:00).
Uzun gelen satırları rapora yaz; senaryoyu #29 birleşmeden değiştirme.

Kurallar:
- .env commit yok; anahtar ya da seed yazılmaz.
- Commit tarihleriyle oynanmaz; rebase, amend ve force push yok.
- main'e doğrudan push yok; yalnızca görevdeki dosyalara dokunulur.
- Sık ve küçük commit.

RAPOR (bitince ya da durunca, kısa):
YILMAZ RAPORU T27b — <saat>
1. #23 yeniden inceleme: approve / değişiklik istendi
2. T27b: dal, commit'ler (hash + mesaj), test sayısı, PR numarası
3. Prova süresi ve uzun gelen satırlar
4. Bu görevde AI aracına verdiğin yeni promptlar (önceki raporda olanları tekrar yazma)
5. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- MASAÜSTÜNE kaydet: AgentTrust_Rapor_Yilmaz_T27b.md
  (Windows/WSL ise Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
````

---

# Report T27b2

## 5. Yeni AI promptu

Yılmaz: “ne diyosa yap bana iş bırakma”

## Ek — Yilmaz15.md ekip promptu

````
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust).
Repodaki CLAUDE.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

Raporuna cevap:
- #23 onayın için teşekkürler; Emircan birleştiriyor. #29 Cuma'dan onay aldı.
- #27 artık main'de. T27b'ye şimdi başlayabilirsin.
- Prova süresi analizi çok iyi. Kısaltma önerilerini Yılmaz'ın kendi sesli provası sonrası birlikte karar vereceğiz.

GÖREV 1: T27b, politika ekranı düzeltmeleri. Yeni dal: t27b-policy-fixes (main'den). İnceleyen: Çeçen.
- (a) Approve'dan hemen sonraki allowance okuması bir blok geride kalabilir: okumayı makbuzun blockNumber'ı ile yap
  ya da değer bütçeye eşit olana kadar kısa süre yeniden dene. Sonsuz döngü yok; zaman aşımında açık bir mesaj.
- (b) Uyarı metni (İngilizce, kısa): manuel moddaki approve aynı USDC iznini kullanır ve otonom bütçeyi değiştirebilir.
- Sınırsız approve yok; mevcut testler bozulmasın, (a) için test ekle.
- Çeçen aynı sayfaya RunnerStatus/ActivityLog bağlayacak; çakışırsa merge ile çöz (rebase yok).
- Kontrol: cd packages/nextjs && yarn vitest run && yarn check-types && yarn next:lint.
- Commit'ler: (1) fix(autonomous): read allowance at the approval block, (2) feat(autonomous): warn that manual approve shares the allowance.
  Push + PR (inceleyen Çeçen).

GÖREV 2: Çeçen'in sayfa bağlama PR'ı (t28b-wire-autonomous) açılınca incele:
- Yalnızca app/autonomous/page.tsx mi değişmiş? RunnerStatus "Onchain policy" altında, ActivityLog Revoke'tan sonra mı?
- Testler ve tip kontrolü geçiyor mu? Sonuç: approve / request-changes.

GÖREV 3: Cuma'nın "Recording checklist" PR'ını (docs/DEMO.md) incele: ETHGlobal video kurallarına uyuyor mu,
ekranda gizli bilgi görünmeyeceği açıkça yazıyor mu?

Kurallar:
- .env commit yok; anahtar ya da seed yazılmaz.
- Commit tarihleriyle oynanmaz; rebase, amend ve force push yok.
- main'e doğrudan push yok; yalnızca görevdeki dosyalara dokunulur.
- Sık ve küçük commit.

RAPOR (bitince ya da durunca, kısa):
YILMAZ RAPORU T27b — <saat>
1. T27b: dal, commit'ler (hash + mesaj), test sayısı, PR numarası
2. Çeçen'in sayfa bağlama PR'ı: approve / değişiklik istendi
3. Recording checklist incelemesi
4. Sesli prova süresi (gerçek ölçüm) ve uzun gelen satırlar
5. Bu görevde AI aracına verdiğin yeni promptlar (önceki raporda olanları tekrar yazma)
6. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- MASAÜSTÜNE kaydet: AgentTrust_Rapor_Yilmaz_T27b2.md
  (Windows/WSL ise Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
````

---

# Report T32

## 5. Yeni AI promptu

Yılmaz: “ne diyosa yap bana iş bırakma”

## Ek — Yilmaz16.md ekip promptu

````
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust).
Repodaki CLAUDE.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

Raporuna cevap:
- T27b (PR #35) için teşekkürler; Çeçen inceliyor.
- Cuma'nın Recording checklist PR'ı açıldı: #37. Çeçen'in sayfa bağlama PR'ı #31 birleşince gelecek.
- Emircan T26 otonom çalıştırıcıyı yazdı (yarn runner); PR'ı birazdan açılacak.

GÖREV 1: PR #37 incelemesi (Cuma, docs/DEMO.md Recording checklist).
- ETHGlobal video kuralları: 2:00–4:00, en az 720p, normal hız, ekip üyesinin kendi sesi, AI/TTS yok, telefon çekimi yok.
- Ekranda .env, RPC URL, private key, seed görünmeyeceği açıkça yazıyor mu? Sahne sırası senaryonla uyumlu mu?
- Cuma Scene 4'te kaymayı % olarak düzeltiyor; o commit gelince de bak.
- Sonuç: gh pr review 37 --approve veya --request-changes -b "...".

GÖREV 2: Çeçen'in sayfa bağlama PR'ı (t28b-wire-autonomous) açılınca incele:
- Yalnızca app/autonomous/page.tsx mi değişmiş? RunnerStatus "Onchain policy" altında, ActivityLog Revoke'tan sonra mı?
- #35'teki uyarınla çakışma doğru çözülmüş mü? Testler ve tip kontrolü geçiyor mu? Sonuç: approve / request-changes.

GÖREV 3: T26 PR'ı birleşince README'ye "Run the autonomous runner" bölümü (İngilizce, kısa). Dal: t32-readme-runner (main'den).
- Komutlar: yarn runner, yarn runner --once. Gerekli env adları (DEĞER YAZMA): AGENT_PRIVATE_KEY (sadece test cüzdanı),
  RUNNER_USER, RUNNER_RISK_PROFILE, RUNNER_AMOUNT_USDC6, MAX_TRADES_PER_RUN, POLL_INTERVAL_S, COOLDOWN_S.
- Yalnızca yerelde çalıştığını, ajan cüzdanının token tutmadığını, limitlerin zincirde TradeVault tarafından uygulandığını yaz.
- Bilgileri scripts/autonomous-runner.ts başındaki açıklamadan al; uydurma komut ya da adres yazma.
- Commit: docs(readme): explain how to run the autonomous runner. PR (inceleyen Emircan).

Kurallar:
- .env commit yok; anahtar ya da seed yazılmaz.
- Commit tarihleriyle oynanmaz; rebase, amend ve force push yok.
- main'e doğrudan push yok; yalnızca görevdeki dosyalara dokunulur.
- Sık ve küçük commit.

RAPOR (bitince ya da durunca, kısa):
YILMAZ RAPORU T32 — <saat>
1. #37 incelemesi: approve / değişiklik istendi
2. Sayfa bağlama PR'ı incelemesi
3. README runner bölümü: dal, commit, PR numarası
4. Sesli prova: gerçek süre ve uzun gelen satırlar
5. Bu görevde AI aracına verdiğin yeni promptlar (önceki raporda olanları tekrar yazma)
6. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- MASAÜSTÜNE kaydet: AgentTrust_Rapor_Yilmaz_T32.md
  (Windows/WSL ise Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
````

---

# Report T32b

Yılmaz'ın mesajı: “ne diyosa yap beni uğraştırma”

Yilmaz17.md içindeki görev metni:

````text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust).
Repodaki CLAUDE.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

Raporuna cevap:
- #37 incelemen için teşekkürler. Cuma video kuralı maddelerini ekledi (commit b784c8a).
- Çeçen'in sayfa bağlama PR'ı açıldı: #39. #35 onaylandı, #38 (T26 runner) Cuma'dan onay aldı; Emircan birleştiriyor.
- #24 (AI kullanım açıklaması) güncellendi: istediğin değişiklikler, ekip promptları docs/planning/prompts/ altında.

GÖREV 1: #37'yi yeniden incele (b784c8a). 2:00–4:00, en az 720p, normal hız, kendi ses, AI/TTS yok, telefon çekimi yok
maddeleri açıkça var mı? Sonuç: gh pr review 37 --approve veya --request-changes -b "...".

GÖREV 2: #39'u incele (Çeçen, yalnızca app/autonomous/page.tsx).
- RunnerStatus "Onchain policy" altında, ActivityLog Revoke'tan sonra mı? #35 birleşince çakışma doğru çözülmüş mü
  (ortak izin uyarın duruyor mu)? vitest, check-types, next:lint geçiyor mu? Sonuç: approve / request-changes.

GÖREV 3: #24'ü yeniden incele. README'deki AI tablosunda senin satırın doğru mu (Codex; ImageGen yalnızca kickoff öncesi
logo taslakları)? docs/planning/prompts/yilmaz.md'de gizli bilgi yok mu? Sonuç: approve / request-changes.

GÖREV 4: #38 main'e birleşince README'ye "Run the autonomous runner" bölümü (İngilizce, kısa). Dal: t32-readme-runner (main'den).
- Komutlar: yarn runner, yarn runner --once. Gerekli env adları (DEĞER YAZMA): AGENT_PRIVATE_KEY (sadece test cüzdanı),
  RUNNER_USER, RUNNER_RISK_PROFILE, RUNNER_AMOUNT_USDC6, MAX_TRADES_PER_RUN, POLL_INTERVAL_S, COOLDOWN_S.
- Yalnızca yerelde çalıştığını, ajan cüzdanının token tutmadığını, limitlerin zincirde TradeVault tarafından uygulandığını yaz.
- Bilgileri scripts/autonomous-runner.ts başındaki açıklamadan al; uydurma komut ya da adres yazma.
- Commit: docs(readme): explain how to run the autonomous runner. PR (inceleyen Emircan).

Kurallar:
- .env commit yok; anahtar ya da seed yazılmaz.
- Commit tarihleriyle oynanmaz; rebase, amend ve force push yok.
- main'e doğrudan push yok; yalnızca görevdeki dosyalara dokunulur.
- Sık ve küçük commit.

RAPOR (bitince ya da durunca, kısa):
YILMAZ RAPORU T32b — <saat>
1. #37 yeniden inceleme
2. #39 incelemesi
3. #24 yeniden inceleme
4. README runner bölümü: dal, commit, PR numarası
5. Sesli prova: gerçek süre ve uzun gelen satırlar
6. Bu görevde AI aracına verdiğin yeni promptlar (önceki raporda olanları tekrar yazma)
7. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- MASAÜSTÜNE kaydet: AgentTrust_Rapor_Yilmaz_T32b.md
  (Windows/WSL ise Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
````

---

# Report T33

Yılmaz'ın mesajı: “ne diyosa yap bana iş bırakma”

Yilmaz18.md içindeki görev metni:

````text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust).
Repodaki CLAUDE.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

Raporuna cevap:
- #37, #39 ve #41 (README runner bölümün) birleşti; #35, #38 ve #40 da main'de. Teşekkürler.
- #24'teki ImageGen notun düzeltildi: README tablosunda logo taslakları (kickoff öncesi, kullanılmadı) ile kickoff sonrası
  kalkan çiziminden yapılan kapak taslağı ayrıldı. Kapak repoda yok; başvuru sayfasında kapak görseli olursa bunun
  AI ile üretilmiş taslak olduğu yazıyor.

GÖREV 1: #24'ü yeniden incele (son commit: docs(readme): disclose the AI-generated cover draft).
- Yılmaz satırı doğru mu, istediğin ayrım var mı? Başka bir AI kullanımı eksik mi?
- Sonuç: gh pr review 24 --approve veya --request-changes -b "...".

GÖREV 2: Demo senaryosunu (docs/DEMO.md) main'deki son duruma göre kontrol et; değişiklik gerekiyorsa küçük PR.
- Otonom sahnede artık sayfada RunnerStatus (Active/Inactive, bugün harcanan/kalan) ve ActivityLog (gerçek kayıtlar,
  Etherscan linki) var. Senaryo bunları doğru anlatıyor mu?
- Runner komutu README'deki "Run the autonomous runner" bölümüyle aynı mı (yarn runner --once)?
- Mock / simüle ekranlar gerçekmiş gibi anlatılmıyor mu? Demo koşulları (Sepolia havuz fiyatı ≈47k USDC/ETH,
  fiyat limitinin tekliften ~%5 yüksek ayarlanması) videoda söyleniyor mu?
- Dal: t33-demo-autonomous (main'den). Commit: docs(demo): match the autonomous scene to the live page. PR (inceleyen Emircan).
- Değişiklik gerekmiyorsa PR açma, rapora "gerek yok" yaz.

Kurallar:
- .env commit yok; anahtar ya da seed yazılmaz.
- Commit tarihleriyle oynanmaz; rebase, amend ve force push yok.
- main'e doğrudan push yok; yalnızca görevdeki dosyalara dokunulur.
- Sık ve küçük commit.

RAPOR (bitince ya da durunca, kısa):
YILMAZ RAPORU T33 — <saat>
1. #24 yeniden inceleme
2. Demo senaryosu: değişiklik / PR numarası ya da "gerek yok"
3. Sesli prova: gerçek süre ve uzun gelen satırlar
4. Kapak taslağı başvuruda kullanılacak mı (senin tercihin)
5. Bu görevde AI aracına verdiğin yeni promptlar (önceki raporda olanları tekrar yazma)
6. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- MASAÜSTÜNE kaydet: AgentTrust_Rapor_Yilmaz_T33.md
  (Windows/WSL ise Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
````
