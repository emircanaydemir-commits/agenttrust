# AI prompts: Enes Çeçen

AI tool: Claude Code.

This file collects the prompts Enes gave to the AI assistant during the event, copied
from the task reports they sent to the team lead (report name = task IDs from
[../TASKS.md](../TASKS.md)). Each report lists only the prompts that were new in that task.
The text is kept as written, in Turkish; most task prompts were drafted by the team lead and pasted
by the member, followed by the member's own short follow-ups. Secrets (keys, seed phrases, RPC URLs,
`.env` values) were never included; the reports were scanned before publishing.
Prompts from tasks before these reports and from later tasks are added as they are collected.

---

# Report T30

## 6. Promptlar

Aşağıda, bu hackathonda Claude Code'a verilen ana promptlar var.
- **Dosyadan gelenler:** Kurulum promptu ve Emircan'ın gönderdiği prompt dosyaları, dosyalardan **olduğu gibi** eklendi.
- **Sohbete yapıştırılanlar:** Dosya olmadan sohbete yapıştırılan iki Emircan mesajı ile Çeçen'in kendi yazdığı kısa promptlar en sonda.
- **Gizli bilgi:** Hiçbirinde private key, seed, RPC URL ya da API anahtarı yok; eklemeden önce tarandı.
- **Dahil edilmeyen dosya:** `Cecen (4).md` AI aracına hiç verilmediği için eklenmedi.

### 6.1 Kurulum promptu (cecen.md, 3 Ara, 20:00 öncesi)

~~~~markdown
# Kurulum Promptu — Çeçen

> **Nasıl kullanılır:** "PROMPT" bölümündeki kod bloğunun tamamını kopyala ve kendi yapay zekâ kodlama aracına (Claude Code, Cursor vb.) yapıştır. Araç bilgisayarını kontrol edecek, eksikleri kuracak, bir **prova kurulumu** yapacak ve sonunda bir kontrol listesi verecek.
>
> **Ne zaman:** Tüm bölümler **bugün 20:00'den önce** yapılır. Kurulum, prova ve test ağından salt okuma, proje kodu sayılmaz.
>
> **Görevlerin:** T04 Uniswap doğrudan takas (**20:00'de başlıyorsun**, repo beklemeden) · T11 teklif adaptörü · T13 deploy + fork testi + TradeVault üzerinden gerçek takas · T21 arayüz ↔ kontrat bağlantısı · T28 otonom günlük ekranı · T30 FEEDBACK.md + Uniswap formu

---

## PROMPT

```text
Sen benim geliştirme ortamı kurulum asistanımsın. ETHGlobal Agentic Markets hackathon'unda
"AgentTrust" adlı projede çalışacağım. Proje Scaffold-ETH 2 (Foundry sürümü) tabanlı bir monorepo:
Next.js + TypeScript + wagmi/viem ve Foundry + Solidity.
Benim rolüm: Uniswap entegrasyonu. İlk gece bir test ağında Uniswap v3 QuoterV2 ile teklif alıp
SwapRouter02 `exactInputSingle` ile USDC→WETH doğrudan takası `cast` komutlarıyla yapacağım.
Sonra TradeVault kontratını test ağına deploy edip doğrulayacak, fork testi yazacak ve arayüzü
kontrata bağlayacağım.

AMAÇ: 3 Aralık 20:00'de ilk dakikadan takasa başlayabilmek ve HİÇBİR kurulum sorunu yaşamamak.

KURALLAR:
- 20:00'den önce proje KODU yazma ve test ağında işlem GÖNDERME. Sadece kurulum, doğrulama,
  atılacak bir prova ve test ağından SALT OKUMA (cast call, cast block-number) yap.
- Private key, seed phrase veya API anahtarı İSTEME, OLUŞTURMA, GÖRÜNTÜLEME. Cüzdan ve hesap
  işlemlerini bana adım adım tarif et, ben kendim yapacağım. Anahtarları bir .env dosyasına
  KENDİM yazacağım; o dosyanın içeriğini okuma.
- Kontrat ve token ADRESLERİNİ ASLA tahmin etme veya hafızandan yazma. Sadece Uniswap'ın resmi
  deployment dokümantasyonundan alınacak; bana nereden bakacağımı göster.
- Bir şeyi kurmadan önce zaten kurulu mu kontrol et. Sistem genelinde değişiklikten önce söyle.
- Önce işletim sistemimi tespit et. Windows'taysam WSL2 (Ubuntu) öner ve tüm araçları WSL içinde kur;
  repo WSL ev dizininde dursun (/mnt/c altında değil).

BÖLÜM A — Temel araçlar (minimum sürümler):
1. Git 2.40+; global user.name ve user.email (bana sor). Windows/WSL ise core.autocrlf=input.
2. Node.js 20 LTS veya üstü (nvm ile) ve `corepack enable`.
3. Foundry: `curl -L https://foundry.paradigm.xyz | bash` ardından `foundryup`.
   forge, cast, anvil PATH'te olmalı. Bu benim ana aracım.
4. jq ve curl.
5. (Opsiyonel) GitHub CLI (gh) ve `gh auth login`.

BÖLÜM B — Editör eklentileri (VS Code veya Cursor):
NomicFoundation.hardhat-solidity · dbaeumer.vscode-eslint · esbenp.prettier-vscode ·
bradlc.vscode-tailwindcss · eamodio.gitlens · tamasfe.even-better-toml · mikestead.dotenv ·
usernamehw.errorlens · github.vscode-pull-request-github
Windows'taysam ek olarak: ms-vscode-remote.remote-wsl

BÖLÜM C — Hesaplar ve test ağı hazırlığı (adım adım tarif et, ben yapacağım):
1. MetaMask eklentisi; YENİ, sadece test için bir cüzdan. MetaMask'a yerel ağ da eklensin:
   RPC http://127.0.0.1:8545, Chain ID 31337.
2. RPC sağlayıcı hesabı (ör. Alchemy veya Infura, ücretsiz plan): aday test ağları için
   (Sepolia, Base Sepolia, Unichain Sepolia) RPC URL'si nasıl alınır.
3. Blok gezgini API anahtarı (Etherscan / Basescan vb.): kontrat doğrulama için nasıl alınır.
4. ETHGlobal faucet (https://ethglobal.com/faucet) ve gerekirse diğer resmi faucet'ler ile
   aday ağlarda test ETH alma adımları.
5. Test USDC: aday ağlarda Uniswap havuzunda kullanılan USDC'nin nereden alınabileceğini araştır
   (ör. Circle'ın resmi test USDC faucet'i) ve bana seçenekleri listele.

BÖLÜM D — Sürüm doğrulama:
git --version · node -v · corepack --version · yarn -v · forge --version · cast --version ·
anvil --version · jq --version — sonuçları tablo halinde göster; eksikleri işaretle.

BÖLÜM E — PROVA KURULUMU (atılacak; proje kodu değildir, commit/push YAPILMAZ):
1. Geçici klasörde (ör. ~/se2-prova) `npx create-eth@latest` → Foundry seç.
2. `yarn install` → Terminal 1: `yarn chain` → Terminal 2: `yarn deploy` → Terminal 3: `yarn start`
   → http://localhost:3000 açılıyor mu?
3. MetaMask yerel ağa bağlanıp örnek kontratta bir işlem yapılabiliyor mu?
4. `forge test` çalışıyor mu?
5. Fork testi provası: `anvil --fork-url <aday ağın RPC URL'si>` ile fork başlat, `cast block-number`
   ile fork'un çalıştığını doğrula. (RPC URL'sini ben .env'e yazacağım, sen sadece değişken adını kullan.)
6. Her şey çalışınca geçici klasörü SİL.
Her adımın sonucunu tabloya yaz.

BÖLÜM F — Test ağı SALT OKUMA hazırlığı (işlem göndermeden):
1. Uniswap'ın resmi deployment sayfasını bana göster; aday ağlar için QuoterV2, SwapRouter02,
   WETH ve USDC adreslerinin yerini göster. Adresleri ben resmi sayfadan kopyalayacağım.
2. Kopyaladığım adreslerle şu salt okuma kontrollerini yap:
   - `cast code <adres> --rpc-url $RPC_URL` → kontrat gerçekten var mı?
   - `cast call <USDC> "decimals()(uint8)"` → 6 mı? `cast call <WETH> "decimals()(uint8)"` → 18 mi?
   - USDC/WETH havuzunun hangi fee seviyesinde (500 / 3000 / 10000) var olduğunu ve likiditesini
     kontrol etmenin yolunu göster (ör. factory `getPool` çağrısı ve havuzun `liquidity()` değeri).
3. QuoterV2 `quoteExactInputSingle` çağrısını `cast call` ile nasıl yapacağımı (sadece okuma)
   bir komut şablonu olarak hazırla; adresleri değişken olarak bırak.
4. 20:00'de çalıştıracağım komut şablonlarını hazırla (adreslerle değil değişkenlerle):
   a. USDC → SwapRouter02 approve (`cast send`)
   b. `exactInputSingle` ile doğrudan takas (`cast send`), recipient benim test cüzdanım
   c. Takas öncesi/sonrası WETH bakiyesi (`cast call balanceOf`)
   Bu şablonları `UNISWAP_NOTES` taslağı olarak bana ver (dosyaya yazma, 20:00'de repoya ekleyeceğim).

BÖLÜM G — Sık sorunlar ve önleme:
- 3000 ve 8545 portları boş mu?
- foundryup sonrası yeni terminalde cast/forge bulunuyor mu?
- RPC sağlayıcısının ücretsiz limitleri ve fork testinde hız sorunları için öneriler.
- anvil yeniden başlatılınca MetaMask "nonce too high" hatası: çözümü
  (MetaMask > Ayarlar > Gelişmiş > Clear activity tab data) not et.
- Test USDC alınamazsa yedek plan: başka aday ağ veya test tokenlarıyla kendi havuzumuz.

SONUÇ:
En sonda bana şunu ver:
- Araç tablosu (sürümleriyle) ve prova kurulumu sonuç tablosu
- Aday test ağları karşılaştırması: RPC hazır mı, test ETH var mı, test USDC bulunabiliyor mu,
  Uniswap v3 adresleri doğrulandı mı, USDC/WETH havuzu ve likiditesi var mı
- Benim elle yapmam gereken adımlar (cüzdan, RPC, API anahtarları, faucet)
- 20:00'de çalıştıracağım komut şablonları
```
~~~~

### 6.2 Ekip_Mesajlari.md (3 Ara 20:20)

~~~~markdown
# Ekibe Gönderilecek Mesajlar

Her mesajın başında **kime** ve **ne zaman** gönderileceği yazıyor. Kod bloğunun içini olduğu gibi kopyala.
Yeni görevlerin mesajları, sırası geldikçe bu dosyaya eklenecek.

---

## 1) ŞİMDİ — Herkese (grup)

```text
Selam ekip, hacking başladı 🚀
Repo kuruluyor, 20:30 gibi GitHub'dan davet gelecek. Davet gelince kabul edin.
O zamana kadar kimse kendi başına repo açmasın, commit atmasın.
Bilgisayar saatiniz otomatik ve İstanbul saat diliminde olsun.
Repo gelene kadar herkes kendi ilk işine repo olmadan başlayabilir, ayrı ayrı yazıyorum.
```

---

## 2) ŞİMDİ — Çeçen'e (T04: Uniswap doğrudan takas, gecenin en kritik işi)

```text
Çeçen, sen repoyu beklemeden T04'e başla:
1) Test ağını ve rotayı netleştir (Uniswap resmi deployment sayfasından: QuoterV2, SwapRouter02,
   USDC, WETH adresleri + likit USDC/WETH havuzu ve fee tier). Adresleri asla tahmin etme.
2) Test cüzdanına test ETH + test USDC al.
3) cast call ile QuoterV2'den teklif al (ör. 10 USDC -> WETH).
4) cast send ile SwapRouter02'ye approve + exactInputSingle ile doğrudan takas yap.
5) Komutları (anahtarsız) not al; repo gelince docs/UNISWAP_NOTES.md'ye yazacaksın.
   Uniswap'la ilgili her sorunu not et, FEEDBACK.md'ye girecek.
İlk teslim gruba tek mesaj: (a) ağ + rota tek satır, (b) aynı rotadan teklif, (c) takas tx linki.
Son tarih: 4 Ara 08:00. O saatte takas yoksa yedek plana geçiyoruz.
⚠️ Private key'i hiçbir yere ve hiçbir AI aracına yapıştırma. Sadece test cüzdanı.
```

---

## 3) ŞİMDİ — Cuma'ya (test vektörleri)

```text
Cuma, repoyu beklemeden test vektörlerini hazırla:
Mimari bölüm 5'teki formüllere göre (ceilDiv, priceFloorMinOut, userApprovedMinOut,
effectiveMinOut, quotedUsdcPerEthX6) en az 10 örnek: normal, sınır, yuvarlama, 0 kayma, 500 BPS kayma.
Hepsini packages/shared/vectors/price-math.json biçiminde JSON'a dök (sayılar string, bigint uyumlu).
Repo gelince:
  - T02: contracts/interfaces/ITradeVault.sol + ISwapRouter02.sol (sadece exactInputSingle, resmi kaynaktan) → forge build
  - Vektör dosyasını ~21:00'de commit edip gruba haber ver; ben T07'de bunu kullanacağım.
```

---

## 4) ŞİMDİ — Yılmaz'a (ajan iskeleti)

```text
Yılmaz, repoyu beklemeden ajan fonksiyonlarının iskeletine başla (mimari bölüm 7.4):
market.ts, risk.ts, cost.ts — her biri saf fonksiyon, hata atmaz, AgentResult döner.
Ortak tipler (lib/types.ts) 21:15 gibi repoda olacak, o zaman iskeleti repoya taşırsın.
Ayrıca T01'i sen kontrol edeceksin: repo gelince yarn install / yarn chain / yarn deploy / yarn start
çalışıyor mu bakıp gruba yaz.
```

---

## 5) REPO HAZIR OLUNCA — Herkese (grup)

```text
Repo hazır ✅  https://github.com/emircanaydemir-commits/agenttrust
1) GitHub davetini kabul edin (e-posta veya github.com/notifications).
2) Kurulum:
   git clone --recurse-submodules https://github.com/emircanaydemir-commits/agenttrust.git
   cd agenttrust
   yarn install
   Terminal 1: yarn chain
   Terminal 2: yarn deploy
   Terminal 3: yarn start   → http://localhost:3000 "AgentTrust" yazmalı
   yarn foundry:test
3) Çalışınca gruba "çalıştı ✅" yazın. Hata alırsanız çıktının ekran görüntüsünü atın.
   (packages/foundry/lib boş gelirse: git submodule update --init --recursive)

Kurallar:
- main'e doğrudan push yok. Her görev için dal aç: git checkout -b t04-uniswap-direct
- Görev bitince Pull Request aç, kontrol eden kişi 1 saat içinde bakar.
- Küçük ve sık commit (günde en az 4). Mesaj biçimi: feat(contract): add PriceMath
- Commit tarihiyle oynamak yok (amend / rebase / --date yok).
- .env dosyaları asla commit edilmez. Private key / API key hiçbir AI aracına yapıştırılmaz.
- AI aracınıza önce repodaki CLAUDE.md dosyasını okutun.
- Sadece kendi görevinizin dosyalarına dokunun.
```
~~~~

### 6.3 Cecen (1).md / Cecen 2.md (3 Ara 20:48, iki dosya aynı)

~~~~markdown
# Çeçen — son mesaj

> Güncelleme: 3 Ara 20:48. Kod bloğunun içini kopyalayıp gönder.

```text
Süper Çeçen 👏 Sepolia · v3 · USDC/WETH · fee 500, teklif tamam.
1) 2 commit'i şimdi push et (git push -u origin t04-uniswap-direct). PR'ı takas gelince açarsın, ama dal görünür olsun.
2) UNISWAP_NOTES.md'de her adresin yanına resmi kaynak linkini yaz (Uniswap deployments sayfası / Circle USDC sayfası).
   Kural: adres uydurulmaz, kaynağı görünür olmalı.
3) Takası yap: approve + exactInputSingle (10 USDC yeter) → WETH bakiyesi arttı mı cast call ile göster.
   Sonra 3. commit: takas notları + FEEDBACK.md → PR (kontrol eden: Cuma).
4) PR #1'i (Cuma, T02) kontrol et: ITradeVault.sol mimari 6.1 ile birebir mi, ISwapRouter02 resmi imzayla aynı mı,
   forge build geçiyor mu? Tamamsa: gh pr review 1 --approve && gh pr merge 1 --merge
5) Takas tx linkini gruba at. Bu "doğrudan Uniswap kanıtı", son tarih 4 Ara 08:00.
```
~~~~

### 6.4 Grup.md (3 Ara 20:54)

~~~~markdown
# Grup — son mesaj

> Güncelleme: 3 Ara 20:54. Kod bloğunun içini kopyalayıp gönder.

```text
📌 Ağ kararı: Sepolia · Uniswap v3 · USDC/WETH · fee 500 (Çeçen, teklif alındı ✅)

⬆️ Herkes yerelde hazır olan işini ŞİMDİ push etsin (birleşmeyi beklemeden):
- Çeçen: git push -u origin t04-uniswap-direct
- Yılmaz: 3 commit (market/risk/cost) → git push -u origin t06-agents → PR (kontrol: Emircan)
- Cuma: 6 küçük commit → git push -u origin t08-tradevault → PR (base: t05-price-math, kontrol: Çeçen)
Kural: tek büyük commit yok, .env asla commit edilmez, commit tarihleriyle oynanmaz.

21:00 kısa toplantı (15 dk) gündem:
1) Çeçen: takas durumu
2) Yılmaz: WSL ne zaman kurulacak (yarn chain için)
3) Herkes: şu an ne yapıyor, nerede takıldı
Durum: T01 ✅ T03 ✅ · T02 PR#1 (Çeçen kontrol) · T05 PR#2 (Emircan kontrol) · T04/T06/T08 push bekliyor
```
~~~~

### 6.5 Cecen.md (3 Ara 21:08)

~~~~markdown
# Çeçen — AI aracına yapıştırılacak prompt

> Güncelleme: 3 Ara 21:08. Aşağıdaki kod bloğunun tamamını kopyalayıp kendi AI aracına yapıştır.

```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust). Repodaki CLAUDE.md, docs/ARCHITECTURE.md,
docs/SCOPE.md kurallarına uy.

Güncel durum:
- main'de: T01, T02 (senin birleştirdiğin PR #1), T03, T05 (PR #2, PriceMath + vektörler).
- t04-uniswap-direct dalım push edildi (config + teklif notları). Ağ: Sepolia · v3 · USDC/WETH · fee 500.
- PR #4 (Cuma, T08 TradeVault) artık base: main — kontrol eden benim.

GÖREV 1 — T04'ü bitir (EN KRİTİK, son tarih 4 Ara 08:00; kontrol eden: Cuma):
1) docs/UNISWAP_NOTES.md: her adresin yanına resmi kaynak linki (Uniswap deployments dokümanı, Circle USDC sayfası).
2) Keystore'u ben (insan) kendi terminalimde "cast wallet import agenttrust-test --interactive" ile gireceğim.
   Sen private key isteme/görme/yazma; sadece --account agenttrust-test kullan.
3) USDC'yi SwapRouter02'ye SADECE takas tutarı kadar approve (ör. 10 USDC) → exactInputSingle
   (recipient = test cüzdanı, amountOutMinimum = teklif × (1 − kayma), sqrtPriceLimitX96 = 0).
4) Takas öncesi/sonrası WETH bakiyesini cast call ile göster.
5) Komutları anahtarsız UNISWAP_NOTES.md'ye, karşılaşılan her sorunu FEEDBACK.md'ye yaz.
6) Commit: "docs(uniswap): add direct swap notes and feedback" → push → PR (base: main, kontrol: Cuma).
7) Takas işlem linkini (sepolia.etherscan.io/tx/...) bana ver.

GÖREV 2 — PR #4'ü kontrol et (T08):
- git fetch && git checkout t08-tradevault && cd packages/foundry && forge test
- docs/ARCHITECTURE.md 6.2–6.4 ve TradeVault 8 kuralı: minOut'u kontrat kendisi hesaplıyor mu (max(priceFloor, userApproved)),
  fon sadece msg.sender'dan, WETH sadece msg.sender'a, sabit çift/rota, deadline, router'a dış calldata yok,
  replay koruması, işlem sonunda router izni 0 ve kontratta token kalmıyor mu.
- Sorun varsa PR'a yorum; yoksa: gh pr review 4 --approve && gh pr merge 4 --merge

Kurallar: .env commit yok; anahtar yazılmaz; commit tarihleriyle oynanmaz; main'e doğrudan push yok;
her parça bitince hemen küçük commit. Bitince kısa özet: takas tx linki, PR linki, PR #4 sonucu.
```
~~~~

### 6.6 Cecen (3).md (3 Ara 21:19)

~~~~markdown
# Çeçen — AI aracına yapıştırılacak prompt

> Güncelleme: 3 Ara 21:19. Aşağıdaki kod bloğunun tamamını kopyalayıp kendi AI aracına yapıştır.

```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust). Repodaki CLAUDE.md, docs/ARCHITECTURE.md,
docs/SCOPE.md kurallarına uy.

Güncel durum:
- main'de: T01, T02 (senin birleştirdiğin PR #1), T03, T05 (PR #2, PriceMath + vektörler).
- t04-uniswap-direct dalım push edildi (config + teklif notları). Ağ: Sepolia · v3 · USDC/WETH · fee 500.
- PR #4 (Cuma, T08 TradeVault) artık base: main — kontrol eden benim.

GÖREV 1 — T04'ü bitir (EN KRİTİK, son tarih 4 Ara 08:00; kontrol eden: Cuma):
1) docs/UNISWAP_NOTES.md: her adresin yanına resmi kaynak linki (Uniswap deployments dokümanı, Circle USDC sayfası).
2) Keystore'u ben (insan) kendi terminalimde "cast wallet import agenttrust-test --interactive" ile gireceğim.
   Sen private key isteme/görme/yazma; sadece --account agenttrust-test kullan.
3) USDC'yi SwapRouter02'ye SADECE takas tutarı kadar approve (ör. 10 USDC) → exactInputSingle
   (recipient = test cüzdanı, amountOutMinimum = teklif × (1 − kayma), sqrtPriceLimitX96 = 0).
4) Takas öncesi/sonrası WETH bakiyesini cast call ile göster.
5) Komutları anahtarsız UNISWAP_NOTES.md'ye, karşılaşılan her sorunu FEEDBACK.md'ye yaz.
6) Commit: "docs(uniswap): add direct swap notes and feedback" → push → PR (base: main, kontrol: Cuma).
7) Takas işlem linkini (sepolia.etherscan.io/tx/...) bana ver.

GÖREV 2 — PR #4'ü kontrol et (T08):
- git fetch && git checkout t08-tradevault && cd packages/foundry && forge test
- docs/ARCHITECTURE.md 6.2–6.4 ve TradeVault 8 kuralı: minOut'u kontrat kendisi hesaplıyor mu (max(priceFloor, userApproved)),
  fon sadece msg.sender'dan, WETH sadece msg.sender'a, sabit çift/rota, deadline, router'a dış calldata yok,
  replay koruması, işlem sonunda router izni 0 ve kontratta token kalmıyor mu.
- Sorun varsa PR'a yorum; yoksa: gh pr review 4 --approve && gh pr merge 4 --merge

EK GÖREV (2 dk, önce bunu yap) — PR #8 teyidi:
github.com/emircanaydemir-commits/agenttrust/pull/8 README'ye 'hackathon öncesi planlama' bildirimi ekliyor (ETHGlobal kuralı).
Sadece doğruysa PR'a şu yorumu yaz: "Confirmed: I wrote no project-specific code before Dec 3 20:00 TRT except the throwaway setup rehearsal."
20:00'den önce projeye özel kod/test/vektör/tasarım yazdıysan yorum olarak açıkça belirt, bildirime ekleyeceğiz. Doğru olması çok önemli.

Kurallar: .env commit yok; anahtar yazılmaz; commit tarihleriyle oynanmaz; main'e doğrudan push yok;
her parça bitince hemen küçük commit. Bitince kısa özet: takas tx linki, PR linki, PR #4 sonucu.
```
~~~~

### 6.7 Cecen (2).md (3 Ara 21:40)

~~~~markdown
# Çeçen — AI aracına yapıştırılacak prompt

> Güncelleme: 3 Ara 21:40. Aşağıdaki kod bloğunun tamamını kopyalayıp kendi AI aracına yapıştır.

```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust), görev T04 (dal: t04-uniswap-direct).
Repodaki CLAUDE.md kurallarına uy.

Emircan'dan geri bildirim:
- PR #4 birleştirme ✅ ve PR #8 yorumu ✅ — dürüst ve ayrıntılı, tam istediğimiz gibi. Önerdiğin satırı
  bildirim metnine ekliyoruz (prova + salt okuma ağ araştırması + commit edilmemiş cast notları). Başka iş yok.
- Adres kaynak linkleri, config ve FEEDBACK kayıtları çok iyi.

GÖREV 1 — T04 takası (MetaMask yolu ile, şimdi):
- Keystore YOLUNU KULLANMA. Private key hiçbir yere yapıştırılmayacak (ne terminale ne AI sohbetine);
  imza MetaMask'ta kalır.
- Önce kontrol: MetaMask açık ve kilidi açık, ağ Sepolia, seçili hesap TEST hesabı (ana cüzdan DEĞİL;
  içinde 0.1 ETH + 20 USDC olan hesap).
- Ben (Çeçen) Chrome'un başındayım ve hazırım. Betiği şimdi başlat; ben localhost:9545'i yenileyip
  Connect → Onayla (approve) → Onayla (swap) yapacağım. Her onay adımında bana ekranda ne göreceğimi kısa söyle.
- Küçük tutar kullan (ör. 5 USDC). Rota: Sepolia · Uniswap v3 · USDC/WETH · fee 500, teklif QuoterV2'den, AYNI rota.
- Takas sonrası: WETH bakiyesi (önce 0 → sonra X), Etherscan tx linki.
- Sonra: commit "docs(uniswap): add direct swap notes and feedback" (UNISWAP_NOTES.md + FEEDBACK.md) → push
  → PR (base: main, kontrol: Cuma). PR açıklamasına tx linki ve öncesi/sonrası bakiye.
- Zaman aşımı yine olursa: neden olduğunu yaz, tekrar dene; 2. denemede de olmazsa DUR ve bana söyle.

GÖREV 2 — T04 PR'ı açılınca: PR #6'yı (Cuma, T15 kontrat hook'ları) incele. Base artık main.
  Kontrol: sadece kendi dosyaları, yarn next:check-types geçiyor, executeBuy parametreleri ITradeVault ile birebir,
  hata mesajları kontrat hatalarıyla eşleşiyor. Uygunsa "Approve" ver ve bana bildir (birleştirmeyi Emircan yapar).

Kurallar: .env commit yok; anahtar/seed yazılmaz ve hiçbir yere yapıştırılmaz; commit tarihleriyle oynanmaz;
main'e doğrudan push yok.

RAPOR (bitince ya da takılınca, Emircan'a gönderilecek; aşağıdaki şablonu doldur, kısa tut):
T04 RAPORU — Çeçen — <saat>
1. Takas: YAPILDI / YAPILMADI (neden)
   - Rota: ağ · versiyon · çift · fee
   - Tutar: <x> USDC → <y> WETH (teklif: <q> WETH)
   - Tx linki (Etherscan): ...
   - WETH bakiyesi: önce ... → sonra ...
2. Commit'ler (hash + mesaj): ...
3. T04 PR linki: ...
4. FEEDBACK.md: kaç kayıt, commit edildi mi
5. PR #6 incelemesi: Approve / değişiklik istendi (ne) / henüz yapılmadı (neden)
6. Takıldığım / Emircan'ın karar vermesi gereken şeyler: ...
7. Sıradaki adımım: ...
```
~~~~

### 6.8 Cecen (5).md (3 Ara 21:55)

~~~~markdown
# Çeçen — AI aracına yapıştırılacak prompt

> Güncelleme: 3 Ara 21:55. Aşağıdaki kod bloğunun tamamını kopyalayıp kendi AI aracına yapıştır.

```text
Bağlam: AgentTrust, görev T04 (dal: t04-uniswap-direct). Repodaki CLAUDE.md kurallarına uy.

Emircan'dan:
1) TAKAS — devam: 127.0.0.1 düzeltmesi doğru 👍 Adresler kontrol edildi: SwapRouter02 0x3bFA…e48E resmi Sepolia adresi,
   approve 5 USDC, minOut = teklif × 0.99 doğru. Ben (Çeçen) şimdi iki onayı veriyorum. Sonra bakiye, tx linki, commit, push, PR.
   Zaman aşımı olursa bir kez daha dene; yine olmazsa DUR ve bana söyle.

2) ÖNEMLİ BULGU — havuz fiyatı (takastan SONRA incele, kod yazma, sadece rapor):
   Teklif: 5 USDC → 105722226776051 wei ⇒ havuz fiyatı ≈ 47.294 USDC/ETH. Gerçek piyasa (CoinGecko) ≈ 1.600 USDC/ETH.
   Sorun: Cost ajanı + TradeVault priceFloor = amountIn / maxUsdcPerEthX6. Kullanıcı gerçekçi bir maks. fiyat girerse
   (ör. 3.200) priceFloor = 0.0015625 WETH > teklif 0.0001057 WETH → HER analiz COST_VETO olur, demo sahne 1 (başarılı takas) imkânsız.
   Yapılacak (salt okuma, işlem YOK):
   a) Sepolia USDC/WETH için diğer fee tier'ları (100, 3000, 10000) QuoterV2 ile 5 USDC teklif al; her birinin fiyatı ve havuz liquidity'si.
   b) Araştırdığın diğer test ağlarında (Base Sepolia, Unichain Sepolia) aynı ölçüm.
   c) Fiyatı piyasaya en yakın VE likiditesi yeterli rota hangisi? Tablo halinde yaz.
   d) Rapora öneri: (i) daha yakın fiyatlı rotaya geçmek mi, (ii) bu rotada kalıp demoyu "test ağı fiyatı" ile
      göstermek mi (kullanıcının maks. fiyatı teklife göre girilir, ekranda piyasa fiyatı ile test havuzu fiyatı AYRI etiketli).
   Karar Emircan'da; rota/config DEĞİŞTİRME. Bu bulguyu FEEDBACK.md'ye de kısa not olarak ekle (testnet havuz fiyatı sapması).

3) Sonra: PR #6 incelemesi (Cuma, T15) — kontrol: sadece kendi dosyaları, yarn next:check-types geçiyor,
   executeBuy parametreleri ITradeVault ile birebir, hata mesajları kontrat hatalarıyla eşleşiyor. Uygunsa Approve ver.

Kurallar: .env commit yok; anahtar/seed yazılmaz ve hiçbir yere yapıştırılmaz; keystore yolu kullanılmaz;
commit tarihleriyle oynanmaz; main'e doğrudan push yok.

RAPOR (bitince ya da takılınca, kısa):
T04 RAPORU — Çeçen — <saat>
1. Takas: YAPILDI / YAPILMADI (neden) · rota · 5 USDC → <y> WETH · tx linki · WETH önce → sonra
2. Commit'ler (hash + mesaj) ve T04 PR linki
3. FEEDBACK.md: kaç kayıt, commit edildi mi
4. Havuz fiyatı tablosu: ağ · fee · 5 USDC teklifi · USDC/ETH fiyatı · liquidity · öneri
5. PR #6 incelemesi: Approve / değişiklik istendi (ne) / yapılmadı (neden)
6. Emircan'ın karar vermesi gerekenler
7. Sıradaki adımım

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- Raporu Markdown dosyası olarak MASAÜSTÜNE kaydet: AgentTrust_Rapor_Cecen_T04.md
  (Windows/WSL kullanıyorsan Windows masaüstüne yaz: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop
  — doğru klasörü sen bul, dosyanın tam yolunu bana söyle.)
- İçerik: doldurulmuş rapor + başlıkta tarih/saat (TRT).
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma. Tx/PR/commit linkleri yazılabilir.
- Dosya hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
```
~~~~

### 6.9 Cecen (6).md (3 Ara 22:15)

~~~~markdown
# Çeçen — AI aracına yapıştırılacak prompt

> Güncelleme: 3 Ara 22:15. Aşağıdaki kod bloğunun tamamını kopyalayıp kendi AI aracına yapıştır.

```text
Bağlam: AgentTrust, görev T04 (dal: t04-uniswap-direct). Repodaki CLAUDE.md kurallarına uy.

Emircan'dan raporuna cevap (rapor çok iyiydi, teşekkürler; PR #6 Approve ✅):

KARAR 1 — CÜZDAN (ÖNCE BU, takastan önce):
0xFAf2…Bb66 key'i ekranda göründü ve o sırada ekran görüntüsü alınıyordu → bu key'i SIZMIŞ say. Bu cüzdan artık kullanılmaz.
Bu adımları Çeçen KENDİSİ, MetaMask'ta elle yapar (AI aracı bu adımlarda ekran görüntüsü ALMAZ, key/seed görmez):
  a) Eski cüzdandaki GERÇEK mainnet ETH'yi hemen kendi güvendiğin başka bir cüzdana gönder.
  b) MetaMask'ta YENİ hesap oluştur: "Hesap ekle" (import DEĞİL), adı "AgentTrust Test". İçinde gerçek para olmayacak.
  c) Eski hesaptan yeni hesaba Sepolia'da gönder: test USDC (20) ve gas için yeterli Sepolia ETH.
  d) Key'in yazılı olabileceği her yeri temizle: PowerShell/terminal geçmişi, not dosyaları, AI sohbetine yapıştırılmışsa o mesaj.
     Repoda olmadığını Çeçen KENDİ terminalinde (AI aracı DEĞİL) kontrol eder; key'in sadece ilk 10 karakterini yazar:
       cd ~/agenttrust && git log --all -p | grep -c "<key'in ilk 10 karakteri>"   → sonuç 0 olmalı.
     Komutu çalıştırdıktan sonra terminal geçmişinden sil (history -d veya PowerShell'de Clear-History).
AI aracı kuralı: ekranda key/seed görünebilecek pencerelerin ekran görüntüsünü ALMA. Key gereken hiçbir komut yazma.

KARAR 2 — ROTA: Ethereum Sepolia · Uniswap v3 · USDC/WETH · fee 500'de KALIYORUZ (en derin havuz, config doğrulanmış,
Cuma'nın fork testi bu rotada geçti). Demoda piyasa fiyatı (CoinGecko) ile test havuzu fiyatı ayrı etiketli gösterilecek.
docs/UNISWAP_NOTES.md'ye kısa "Route decision" bölümü ekle: neden Sepolia 500, ölçüm tablosu (Base/Unichain dahil) ve
"testnet pool price ≈ 47k USDC/ETH, max price is set from the quote in the demo" notu. Config DEĞİŞMEZ.

GÖREV 1 — T04 takası (YENİ "AgentTrust Test" hesabıyla):
- Sıra önemli: Ben (Çeçen) Chrome'u öne alıp hazır olduğumu söyleyince betiği başlat. Betik başlar başlamaz bana
  "ŞİMDİ http://127.0.0.1:9545 aç" de; ben hemen açıp Connect → Onayla (approve 5 USDC, spender SwapRouter02 0x3bFA…e48E) → Onayla (swap).
- Hesap seçimini kontrol et: bağlanan adres YENİ hesap olmalı (0xFAf2…Bb66 DEĞİL). Değilse DUR.
- Yeni teklif al (fiyat değişmiş olabilir), minOut = teklif × 0.99.
- Sonra: WETH önce/sonra, Etherscan tx linki → commit "docs(uniswap): add direct swap notes and feedback" → push →
  PR (base: main, kontrol: Cuma). PR açıklamasına tx linki, bakiyeler ve rota kararı.
- 2 denemede de bağlanamazsa DUR ve raporla.

GÖREV 2 — PR #11'i incele (Cuma, T13 fork testi; kontrol eden sensin):
  Sadece packages/foundry/test/TradeVaultFork.t.sol değişiyor mu · adresler config.ts ile aynı mı (resmi kaynak) ·
  SEPOLIA_RPC_URL yokken test atlanıyor mu (forge test → hepsi geçer, fork atlanır) · RPC/anahtar koda yazılmamış mı ·
  masterMinter prank'ı sadece testte mi. Kendi .env'inde SEPOLIA_RPC_URL varsa fork testini de çalıştır.
  Uygunsa Approve ver (birleştirmeyi Emircan yapar).

Sonra: bu gecelik bu kadar. T11 (teklif adaptörü, lib/uniswap/quote.ts) planda 4 Ara 08:00; yarın sabah başlarsın.

Kurallar: .env commit yok; anahtar/seed yazılmaz, gösterilmez, yapıştırılmaz; keystore yolu yok; commit tarihleriyle oynanmaz;
rebase/amend/force push yok; main'e doğrudan push yok.

RAPOR (bitince ya da takılınca, kısa):
T04 RAPORU 2 — Çeçen — <saat>
1. Cüzdan: mainnet ETH taşındı mı (EVET/HAYIR) · yeni hesap adresi (sadece 0x1234…abcd biçiminde kısaltılmış) · test fonları aktarıldı mı · temizlik yapıldı mı
2. Takas: YAPILDI / YAPILMADI · 5 USDC → <y> WETH · tx linki · WETH önce → sonra
3. Commit'ler (hash + mesaj) · T04 PR linki · UNISWAP_NOTES rota kararı eklendi mi
4. PR #11 incelemesi: Approve / değişiklik istendi (ne)
5. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- Raporu MASAÜSTÜNE kaydet: AgentTrust_Rapor_Cecen_T04-2.md
  (Windows/WSL ise Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
```
~~~~

### 6.10 Cecen (7).md (3 Ara 22:35)

~~~~markdown
# Çeçen — AI aracına yapıştırılacak prompt

> Güncelleme: 3 Ara 22:35. (Önceki mesajın yerine geçer; cüzdan adımları aynı.) Aşağıdaki kod bloğunun tamamını kopyalayıp kendi AI aracına yapıştır.

```text
Bağlam: AgentTrust, görev T04 (dal: t04-uniswap-direct). Repodaki CLAUDE.md kurallarına uy.

Emircan'dan raporuna cevap (rapor çok iyiydi, teşekkürler; PR #6 Approve ✅):

KARAR 1 — CÜZDAN (ÖNCE BU, takastan önce):
0xFAf2…Bb66 key'i ekranda göründü ve o sırada ekran görüntüsü alınıyordu → bu key'i SIZMIŞ say. Bu cüzdan artık kullanılmaz.
Bu adımları Çeçen KENDİSİ, MetaMask'ta elle yapar (AI aracı bu adımlarda ekran görüntüsü ALMAZ, key/seed görmez):
  a) Eski cüzdandaki GERÇEK mainnet ETH'yi hemen kendi güvendiğin başka bir cüzdana gönder.
  b) MetaMask'ta YENİ hesap oluştur: "Hesap ekle" (import DEĞİL), adı "AgentTrust Test". İçinde gerçek para olmayacak.
  c) Eski hesaptan yeni hesaba Sepolia'da gönder: test USDC (20) ve gas için yeterli Sepolia ETH.
  d) Key'in yazılı olabileceği her yeri temizle: PowerShell/terminal geçmişi, not dosyaları, AI sohbetine yapıştırılmışsa o mesaj.
     Repoda olmadığını Çeçen KENDİ terminalinde (AI aracı DEĞİL) kontrol eder; key'in sadece ilk 10 karakterini yazar:
       cd ~/agenttrust && git log --all -p | grep -c "<key'in ilk 10 karakteri>"   → sonuç 0 olmalı.
     Komutu çalıştırdıktan sonra terminal geçmişinden sil (history -d veya PowerShell'de Clear-History).
AI aracı kuralı: ekranda key/seed görünebilecek pencerelerin ekran görüntüsünü ALMA. Key gereken hiçbir komut yazma.

KARAR 2 — ROTA: Ethereum Sepolia · Uniswap v3 · USDC/WETH · fee 500'de KALIYORUZ (en derin havuz, config doğrulanmış,
Cuma'nın fork testi bu rotada geçti). Demoda piyasa fiyatı (CoinGecko) ile test havuzu fiyatı ayrı etiketli gösterilecek.
docs/UNISWAP_NOTES.md'ye kısa "Route decision" bölümü ekle: neden Sepolia 500, ölçüm tablosu (Base/Unichain dahil) ve
"testnet pool price ≈ 47k USDC/ETH, max price is set from the quote in the demo" notu. Config DEĞİŞMEZ.

GÖREV 1 — T04 takası (YENİ "AgentTrust Test" hesabıyla):
- Sıra önemli: Ben (Çeçen) Chrome'u öne alıp hazır olduğumu söyleyince betiği başlat. Betik başlar başlamaz bana
  "ŞİMDİ http://127.0.0.1:9545 aç" de; ben hemen açıp Connect → Onayla (approve 5 USDC, spender SwapRouter02 0x3bFA…e48E) → Onayla (swap).
- Hesap seçimini kontrol et: bağlanan adres YENİ hesap olmalı (0xFAf2…Bb66 DEĞİL). Değilse DUR.
- Yeni teklif al (fiyat değişmiş olabilir), minOut = teklif × 0.99.
- Sonra: WETH önce/sonra, Etherscan tx linki → commit "docs(uniswap): add direct swap notes and feedback" → push →
  PR (base: main, kontrol: Cuma). PR açıklamasına tx linki, bakiyeler ve rota kararı.
- 2 denemede de bağlanamazsa DUR ve raporla.

GÖREV 2 — PR #11 incelemen için teşekkürler ✅ (Approve verdin, Emircan birleştirdi). Bu görev bitti.

GÖREV 3 (T04 PR'ından sonra; gece yetişmezse yarın sabah T11'den önce) — PR #14'ü incele (Emircan, T12 piyasa verisi):
  lib/market-data/*: CoinGecko /coins/markets çağrısı, 30 sn önbellek, 5 sn zaman aşımı, ondalık→bigint (float yok),
  600 sn eski veri kuralı, API anahtarı sadece header'da. cd packages/nextjs && yarn vitest run __tests__/market-data.test.ts
  Uygunsa Approve ver. T11'de (quote.ts) aynı yapıyı kullan: hata → ayrı hata sınıfı, analyze bunu dataIssues'a çevirir.

Sonra: bu gecelik bu kadar. T11 (teklif adaptörü, lib/uniswap/quote.ts) planda 4 Ara 08:00; yarın sabah başlarsın.

Kurallar: .env commit yok; anahtar/seed yazılmaz, gösterilmez, yapıştırılmaz; keystore yolu yok; commit tarihleriyle oynanmaz;
rebase/amend/force push yok; main'e doğrudan push yok.

RAPOR (bitince ya da takılınca, kısa):
T04 RAPORU 2 — Çeçen — <saat>
1. Cüzdan: mainnet ETH taşındı mı (EVET/HAYIR) · yeni hesap adresi (sadece 0x1234…abcd biçiminde kısaltılmış) · test fonları aktarıldı mı · temizlik yapıldı mı
2. Takas: YAPILDI / YAPILMADI · 5 USDC → <y> WETH · tx linki · WETH önce → sonra
3. Commit'ler (hash + mesaj) · T04 PR linki · UNISWAP_NOTES rota kararı eklendi mi
4. PR #11 ✅ (birleşti) · PR #14 incelemesi: Approve / değişiklik istendi (ne) / yarın
5. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- Raporu MASAÜSTÜNE kaydet: AgentTrust_Rapor_Cecen_T04-2.md
  (Windows/WSL ise Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
```
~~~~

### 6.11 Cecen (8).md (3 Ara 23:55)

~~~~markdown
# Çeçen — AI aracına yapıştırılacak prompt

> Güncelleme: 3 Ara 23:55. Önceki tüm mesajların yerine geçer. Aşağıdaki kod bloğunun tamamını kendi AI aracına yapıştır.

```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust). CLAUDE.md kurallarına uy.

Emircan'dan — DEVİR: T04 takası ve T11 (teklif adaptörü) Emircan'a geçti. Sen bu iki işi BIRAK.
- t04-uniswap-direct dalına YENİ COMMIT ATMA (Emircan bu dalı devralıyor; config, notlar, FEEDBACK aynen kullanılacak — çok iyi iş ✅).
- Takas betiğini (cast --browser komutları / script dosyası) push etmediysen: dosyanın İÇERİĞİNİ key/RPC URL/adres
  bilgileri OLMADAN bana (Emircan'a) gönder; dala commit etme. Push ettiysen sadece dosya adını söyle.
- Takası BAŞLATMA, betiği çalıştırma.

TEK İŞ (bu gece, Çeçen KENDİSİ elle yapar, AI aracı ekran görüntüsü ALMAZ):
- Eski cüzdandaki (0xFAf2…Bb66) GERÇEK mainnet ETH'yi kendi güvendiğin başka bir cüzdana taşı. Key sızmış sayılıyor.
- Eski cüzdanı artık hiçbir işte kullanma. Key'in yazılı olduğu not/terminal geçmişi varsa temizle.
- .env dosyandaki eski cüzdanla ilgili satırları sil (commit edilmez zaten, ama yerel kopyada da kalmasın).

Yarın sabah sana yeni görev gelecek (T13 deploy + TradeVault üzerinden gerçek takas, Cuma kontrol eder).

RAPOR (kısa, WhatsApp'tan Emircan'a):
ÇEÇEN GECE — <saat>
1. Mainnet ETH taşındı mı: EVET/HAYIR
2. Takas betiği: push edildi (dosya adı) / içeriği gönderildi / yok
3. Not: ...
Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
Kısa olduğu için masaüstü dosyası gerekmez; metni doğrudan WhatsApp'tan gönder.
```
~~~~

### 6.12 Cecen (9).md (4 Ara 00:40)

~~~~markdown
# Çeçen — AI aracına yapıştırılacak prompt

> Güncelleme: 4 Ara 00:40. Önceki mesajların yerine geçer. Aşağıdaki kod bloğunun tamamını kendi AI aracına yapıştır.

```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust). Komutları sen çalıştır.

Durum: T04 TAMAM ✅. Emircan senin betiğinle yeni bir test cüzdanından Sepolia'da gerçek takası yaptı:
5 USDC → 105629651493323 wei WETH, QuoterV2 teklifiyle birebir aynı. PR #19 açık (senin commit'lerin de içinde).
Betiğe iki düzeltme eklendi: macOS için stdbuf kaldırıldı; genel RPC bir blok geride kaldığında
approve sonrası allowance 0 okunuyordu, artık yeniden deneniyor ve allowance varsa approve atlanıyor.
Ders (ileride zincire yazan her işte): işlem sonrası okumaları makbuzun blok numarasıyla yap ya da yeniden dene.

GÖREV — Bu gece tek iş: eski (sızmış) cüzdandaki mainnet ETH'yi taşı, sonra uyu.
- Eski cüzdan: 0xFAf2…Bb66 (anahtarı ekranda/AI loglarında göründü → artık güvensiz kabul ediliyor).
- MetaMask'ta Ethereum Mainnet'te, eski hesaptan KENDİ güvenli ana cüzdanına "Gönder" → "Maks." ile gönder
  (gas düşüldükten sonra kalanı). Tutar çok küçük (~0.00019 ETH); gas'a yetmezse bırak ve raporda yaz.
- Bu işlemi sen elle yap; AI aracına anahtar, seed veya ekran görüntüsünde anahtar GÖSTERME.
- Sonra eski hesabı MetaMask'ta "Hesabı kaldır" ile gizle; bir daha hiçbir yerde kullanma.

Değişiklik: T13 (TradeVault Sepolia deploy + kasa üzerinden gerçek takas) de Emircan'a geçti; bu gece o yapıyor.
Yarın (4 Ara, sabah) senin için yeni görev gelecek; sabaha kadar dinlen.

Kurallar: anahtar/seed hiçbir yere yazılmaz ve AI'ya gösterilmez; .env commit yok; commit tarihleriyle oynanmaz.

RAPOR (kısa):
ÇEÇEN GECE 2 — <saat>
1. Mainnet ETH taşındı mı: EVET (tx linki) / HAYIR (neden)
2. Eski hesap MetaMask'tan kaldırıldı mı

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- MASAÜSTÜNE kaydet: AgentTrust_Rapor_Cecen_Gece2.md
  (Windows/WSL ise Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
```
~~~~

### 6.13 Cecen (10).md (4 Ara 14:40)

~~~~markdown
# Çeçen: AI aracına yapıştırılacak prompt

> Güncelleme: 4 Ara 14:40. Önceki mesajların yerine geçer. Aşağıdaki kod bloğunun tamamını kendi AI aracına yapıştır.

```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust).
Repodaki CLAUDE.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

Durum:
- T04 bitti: Sepolia'da doğrudan takas yapıldı (PR #19 birleşti).
- T13 ve T11'i Emircan tamamladı:
  · TradeVault Sepolia'da (0xe33684C72188C0FFBc200E8a26e1bd9Fee2c69A1); kasa üzerinden gerçek takas (PR #21).
  · Teklif adaptörü PR #22'de.
- /api/analyze canlı veriyle çalışıyor: CoinGecko + Uniswap QuoterV2.
- KARAR: otonom modu bugün yetiştiriyoruz.

GÖREV 0 (önce, kısa): Eski cüzdandaki (0xFAf2…Bb66) mainnet ETH'yi taşıdın mı? Rapora yaz.
Bu cüzdan projede bir daha ASLA kullanılmayacak.

GÖREV 1: T30, Uniswap ödül şartları. Bu bir ETHGlobal şartı, yapılmazsa ödül hakkı tehlikeye girer.
(a) FEEDBACK.md'ye yeni notlar ekle (dal: t30-feedback, main'den).
    Kendi T04 deneyiminden yaz: neyde zorlandın, hangi doküman eksikti, ne iyi çalıştı.
    Bizim karşılaştıklarımız da girebilir:
    · Public RPC bir blok geride kalıyor; receipt'ten hemen sonra yapılan okumalar eski sonuç veriyor.
    · Sepolia test havuzu ETH'yi ≈47.000 USDC'den fiyatlıyor, piyasa fiyatından çok farklı.
    · Resmi Sepolia adreslerini bulmak için birden fazla sayfaya bakmak gerekti.
    Format mevcut kayıtlarla aynı olsun. Commit ve push et, PR aç (inceleyen Emircan).
(b) Uniswap Developer Feedback Form'u doldur: https://developers.uniswap.org/hackathon-feedback
    Formda FEEDBACK.md'nin GitHub linki olmalı: https://github.com/emircanaydemir-commits/agenttrust/blob/main/FEEDBACK.md
    Gönderdikten sonra onay ekranının ekran görüntüsünü al ve rapora "gönderildi + saat" yaz.
    Formda kişisel bilgi istenirse kendi bilgilerini kullan; anahtar ya da seed asla.
(c) README'deki Uniswap kod linklerini Emircan ekledi (PR #24).
    quote.ts linki PR #22 birleşince eklenecek; sende bu iş yok.

GÖREV 2: T21b'ye hazırlık. Kod yazma, sadece oku.
- T21b'de useTradeFlow (T19) ve revalidate (T20) TradeActions.tsx'e bağlanacak.
  İmza düğmesi yalnızca previewMinOut eşleşirse ve simülasyon başarılıysa açılacak.
- Emircan T18'i (arayüz → /api/analyze) ve T20'yi (imzadan önce yeniden kontrol) bitirince başlayacaksın.
- Şimdiden şunları oku ve kısa bir uygulama planı çıkar:
  packages/nextjs/hooks/agenttrust/useTradeFlow.ts, components/agenttrust/TradeActions.tsx, docs/ARCHITECTURE.md bölüm 8 (arayüz akışı).

Kurallar:
- .env commit yok; anahtar ya da seed yazılmaz.
- Commit tarihleriyle oynanmaz; rebase, amend ve force push yok.
- main'e doğrudan push yok; yalnızca görevdeki dosyalara dokunulur.
- Sık ve küçük commit.

ETHGLOBAL KURALI (AI kullanımı): Hackathon, AI'ın nerede ve nasıl kullanıldığının açıkça yazılmasını,
kullanılan promptların da repoya konmasını istiyor. Bunu rapora ekle (aşağıda).

RAPOR (bitince ya da durunca, kısa):
ÇEÇEN RAPORU T30 — <saat>
1. Eski cüzdan: ETH taşındı mı (evet/hayır, saat). Adres ve tx'i yazma, sadece durum.
2. FEEDBACK.md: dal, commit (hash + mesaj), PR numarası
3. Uniswap Feedback Form: gönderildi mi, saat
4. T21b planı: kısa madde listesi
5. AI kullanımı: hangi AI aracını kullandın (örn. opencode, Claude Code, Cursor) ve hangi görevlerde veya dosyalarda (T04, T30 vb.)
6. Promptların: bu hackathonda AI aracına verdiğin ana promptları (kurulum promptu dahil, Emircan'ın
   gönderdikleri ve kendi yazdıkların) olduğu gibi ekle. Gizli bilgi varsa çıkar.
7. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- MASAÜSTÜNE kaydet: AgentTrust_Rapor_Cecen_T30.md
  (Windows/WSL ise Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
```
~~~~

### 6.x Sohbete doğrudan yapıştırılan Emircan mesajları

**3 Ara ~20:35 (T04 ara mesajı):**
```text
Süper Çeçen, teklif geldiyse rota doğru demektir 👍
1) Test USDC: faucet.circle.com → seçtiğin ağ → test cüzdan adresin. Gas için de test ETH lazım (ethglobal.com/faucet).
2) Keystore: kendi terminalinde  cast wallet import agenttrust-test --interactive
   Private key'i sadece bu komuta yaz, hiçbir yere/AI'a yapıştırma. Sadece TEST cüzdanı.
   Sonra cast send ... --account agenttrust-test ile approve + exactInputSingle.
3) Şu ana kadarkini commit et: (1) config, (2) teklif notları. Takas gelince (3) takas notları + FEEDBACK. Sonra PR.
4) Hangi ağ ve fee tier'ı seçtiğini gruba tek satırla yaz (ör. "Sepolia · v3 · USDC/WETH · 500").
```

**3 Ara ~21:19 (PR #4 birleştirme, PR #8 teyidi, T04, PR #6):**
```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust). Repodaki CLAUDE.md, docs/ARCHITECTURE.md,
docs/SCOPE.md kurallarına uy. Komutları sen çalıştır, bana elle adım tarif etme. Sırayla yap:

1) PR #4'ü birleştir (1 dk) — Cuma'nın T08 TradeVault'u, zaten onayladım:
   gh pr merge 4 --merge --repo emircanaydemir-commits/agenttrust
   (Çakışma olursa DUR ve bana söyle.)

2) PR #8'e teyit yorumu (1 dk) — README'ye "hackathon öncesi planlama" bildirimi (ETHGlobal kuralı).
   SADECE doğruysa:
   gh pr comment 8 --repo emircanaydemir-commits/agenttrust --body "Confirmed: I wrote no project-specific code before Dec 3 20:00 TRT except the throwaway setup rehearsal."
   20:00'den önce projeye özel kod/not/komut hazırladıysan bunu yorum olarak açıkça yaz.

3) T04'ü BİTİR — EN KRİTİK İŞ (son tarih 4 Ara 08:00; kontrol eden: Cuma). Dal: t04-uniswap-direct
   Ağ: Sepolia · Uniswap v3 · USDC/WETH · fee 500. Cüzdanda 0.1 Sepolia ETH + 20 test USDC var.
   a) docs/UNISWAP_NOTES.md: her adresin yanına resmi kaynak linki (Uniswap deployments dokümanı, Circle USDC sayfası).
   b) Keystore'u ben (insan) kendi terminalimde "cast wallet import agenttrust-test --interactive" ile gireceğim.
      Sen private key isteme/görme/yazma; sadece --account agenttrust-test kullan.
   c) USDC'yi SwapRouter02'ye SADECE 10 USDC approve et → exactInputSingle ile 10 USDC → WETH
      (recipient = test cüzdanı, fee 500, amountOutMinimum = teklif × (1 − %1), sqrtPriceLimitX96 = 0).
   d) Takas öncesi/sonrası WETH bakiyesini cast call ile göster.
   e) Komutları anahtarsız UNISWAP_NOTES.md'ye, karşılaştığın her Uniswap sorununu FEEDBACK.md'ye yaz.
   f) Commit: "docs(uniswap): add direct swap notes and feedback" → push → PR (base: main, kontrol: Cuma).
   g) Bana takas işlem linkini ver (sepolia.etherscan.io/tx/...).

4) Vakit kalırsa — PR #6 kontrolü (Cuma, T15 hook'lar). PR #4 birleştikten sonra:
   git fetch && git checkout t15-contract-hooks → cd packages/nextjs && yarn next:check-types
   Kontrol: approve SADECE amountIn kadar mı (sınırsız yok), previewMinOut ekrandaki değerle karşılaştırılıyor mu,
   simulateContract → write → receipt → TradeResult akışı doğru mu. Tamamsa: gh pr review 6 --approve
   (T04 bitmeden buna geçme.)

Kurallar: .env commit yok; anahtar yazılmaz; commit tarihleriyle oynanmaz; main'e doğrudan push yok;
her parça bitince hemen küçük commit. Bitince kısa özet: PR #4 durumu, takas tx linki, T04 PR linki.
```

### 6.y Çeçen'in kendi yazdığı promptlar (sırayla, olduğu gibi)

- `bunu bana kur` (kurulum promptu dosyasıyla birlikte)
- `ben cecen enes benim işlerimi yap` (Ekip_Mesajlari.md ile)
- `sen yap`
- `neyse geç onu bunu yapalım sırasıyal` (Cecen (1).md / Cecen 2.md ile)
- `Evet, onayla ve birleştir`
- `yap iki takasıda`
- `bunu yap` (Grup.md ile)
- `Evet, onayla`
- `bizim kendimize kadar olan kısmı tamamsa yeter ama tamam deilse git aç o siteyi yap yetki veriyorum`
- `şu işlerin hepsini yap yapmadıgın sorunları söyle gruba bildiryim` (Cecen (3).md + 21:19 mesajıyla)
- `MetaMask ile`
- `bidaha bana hiçbir soru sorma full yap hangisi daha mantıklı ise ona göre yap bana bişey sorma sana attıgım promtlara göre yap`
- (Cecen (2).md, (5), (6), (7), (8), (9), (10) dosyaları ek mesaj olmadan verildi.)
- Kurulum sırasında arada sorulan kısa sorular (WSL şifresi, GitHub girişi, MetaMask kurulumu vb.) burada listelenmedi; bunlar araç kullanımıyla ilgili sorulardı, proje promptu değildi.

---

# Report T28

## 5. Bu görevde AI aracına verilen yeni promptlar

T30 raporunda olanlar tekrar yazılmadı.

### 5.1 Cecen (11).md (4 Ara 15:35, olduğu gibi)

~~~~markdown
# Çeçen: AI aracına yapıştırılacak prompt

> Güncelleme: 4 Ara 15:35. Önceki mesajların yerine geçer. Aşağıdaki kod bloğunun tamamını kendi AI aracına yapıştır.
> **Önce sen (AI değil):** Eski cüzdandaki mainnet ETH'yi MetaMask'ta kendin taşı. Bitince gruba "taşındı" yaz.

```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust).
Repodaki CLAUDE.md, docs/ARCHITECTURE.md (özellikle bölüm 10) ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

Raporuna cevap:
- PR #26 (FEEDBACK) için teşekkürler. Emircan inceleyip birleştirecek.
- T21b planın çok iyi; T18 ve T20 bitince başlayacaksın. T18 push edildi (dal t18-ui-live-analysis).
- Uniswap Feedback Form: PR #26 birleşince telefondan veya hotspot ile gönder. Cevaplar raporundaki gibi kalsın.
  Tek değişiklik: "Completed a project?" sorusuna "Partially" yaz.
- Promptların ve AI kullanımın repoya eklenecek. Emircan bunu PR #24'e koyuyor.

GÖREV 1: İki inceleme (sen inceleyicisin; her biri için gh pr checkout <no>).
(a) PR #25 (Cuma, T25: setAgentPolicy, revokeAgent, executeBuyFor).
    Çalıştır: cd packages/foundry && forge build && forge test -vv (32 test geçmeli).
    Mimari 10.2 tablosuyla karşılaştır:
    · NotAuthorizedAgent, PolicyExpired ve PolicyLimitExceeded doğru yerlerde mi?
    · Günlük limit block.timestamp / 1 days ile mi sayılıyor?
    · Fon her zaman user'dan çekiliyor, WETH her zaman user'a gidiyor mu?
    · Ajan hiç token tutmuyor mu?
    · Manuel executeBuy testleri hâlâ geçiyor mu?
    · ITradeVault.sol değişmemiş mi?
(b) PR #27 (Yılmaz, T27: /autonomous politika ekranı).
    Çalıştır: cd packages/nextjs && yarn vitest run && yarn check-types.
    · Approve tam olarak toplam bütçe kadar mı? Sınırsız approve olmamalı.
    · Revoke düğmesi her zaman görünüyor mu?
    · Politika alanları ITradeVault.sol'deki AgentPolicy struct'ıyla aynı mı?
- Sonuç: gh pr review <no> --approve veya --request-changes -b "...". Birleştirmeyi Emircan yapacak.

GÖREV 2: T28, otonom durum ve günlük ekranı. Yeni dal: t28-autonomous-status (main'den).
- Dosyalar:
  packages/nextjs/lib/autonomous/types.ts (YENİ, sadece tip)
  packages/nextjs/components/agenttrust/autonomous/RunnerStatus.tsx
  packages/nextjs/components/agenttrust/autonomous/ActivityLog.tsx
  packages/nextjs/lib/mock/autonomous-log-fixtures.ts (YENİ)
- lib/autonomous/types.ts'e TAM OLARAK bu tipi yaz. Emircan'ın T26 çalıştırıcısı da bunu kullanacak, o yüzden değiştirme:
    export type AutonomousLogStatus = "NO_TRADE" | "SIMULATION_FAILED" | "SUBMITTED" | "CONFIRMED" | "REVERTED" | "ERROR";
    export interface AutonomousLogEntry {
      at: number;                 // unix saniye
      user: `0x${string}`;
      requestId: `0x${string}` | null;
      analysisId: string | null;
      decision: "PROPOSED" | "NO_TRADE" | null;
      reasonCodes: string[];
      votes: { market: "YES" | "NO" | "ABSTAIN"; risk: "YES" | "NO" | "ABSTAIN"; cost: "YES" | "NO" | "ABSTAIN" } | null;
      amountInUsdc6: string | null;
      status: AutonomousLogStatus;
      txHash: `0x${string}` | null;
      message: string;            // kısa İngilizce açıklama, gizli bilgi yok
    }
    export interface AutonomousLogResponse { entries: AutonomousLogEntry[] }   // en yeni en başta
- RunnerStatus:
  · Politikayı zincirden okur: TradeVault.policies(user). Cuma'nın T25'i public mapping ekledi.
  · Bugünkü harcamayı spentToday / spentDay ile okur.
  · Gösterilecekler: politika aktif mi (iptal edilmiş veya süresi geçmişse "inactive"), kalan süre, bugünkü harcama / günlük limit, işlem başı limit.
  · Okumalar scaffold-eth hook'larıyla (useScaffoldReadContract) yapılsın.
- ActivityLog:
  · GET /api/autonomous/log'u 5 saniyede bir okur.
  · Her satırda: zaman, 3 oy rozeti, karar, durum, varsa Sepolia Etherscan işlem linki, mesaj.
  · Endpoint henüz yok (T26'da Emircan yazacak). O gelene kadar fixture dosyasındaki sahte günlükle göster
    ve "Simulated log" diye etiketle. Endpoint 404 dönerse fixture'a düş.
- app/autonomous/page.tsx Yılmaz'ın dosyası (PR #27). Bileşenleri oraya sen bağlama; PR açıklamasında nasıl bağlanacağını yaz.
- Test: fixture ile ekran görüntüsü; yerel Anvil'de (Cuma'nın T25 dalı + DeployLocal) politika durumu okunuyor mu?
- Commit'ler: (1) tipler + fixture, (2) RunnerStatus, (3) ActivityLog. Bitince PR aç, inceleyen Emircan.

Kurallar:
- .env commit yok; anahtar ya da seed yazılmaz. Eski cüzdan (0xFAf2…) hiçbir yerde kullanılmaz.
- Commit tarihleriyle oynanmaz; rebase, amend ve force push yok.
- main'e doğrudan push yok; yalnızca görevdeki dosyalara dokunulur.
- Sık ve küçük commit.

RAPOR (bitince ya da durunca, kısa):
ÇEÇEN RAPORU T28 — <saat>
1. Eski cüzdan: ETH taşındı mı (evet/hayır)
2. Uniswap Feedback Form: gönderildi mi, saat
3. İncelemeler: #25 / #27 → approve / değişiklik istendi · bulunanlar
4. T28: dal, commit'ler (hash + mesaj), ekran görüntüsü, PR numarası
5. Bu görevde AI aracına verdiğin yeni promptlar (önceki raporda olanları tekrar yazma)
6. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- MASAÜSTÜNE kaydet: AgentTrust_Rapor_Cecen_T28.md
  (Windows/WSL ise Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
```
~~~~

### 5.2 Çeçen'in kendi yazdığı promptlar (T30 raporundan sonra ve o raporda eksik kalanlar, olduğu gibi)

- `şu attıgım md dosyasını yap işler deişmiş olabilir`
- `bittimi yokmu whatsap grubuna atacagım promt` (Cecen (8).md ile)
- `problem ne yapsana`
- `PROJE İÇİN EKSTA BU OLSA DENİLECEK KULLANICI KISMINDA DEDİGİN VARSA ONU BİR MD DOSYASI HALİNDE YAZ`
  - Sonuç: `AgentTrust_Ek_Ozellik_Onerileri.md` dosyası. Kullanıcı tarafı için 22 öneri; repoya eklenmedi.
- `DEVAM EDİYORSUN DEMİ` (PR incelemeleri sırasında araç yarıda kesildikten sonra)
- (Cecen (9).md, Cecen (10).md ve Cecen (11).md ek mesaj olmadan verildi; (9) ve (10) T30 raporunda.)

---

# Report T20-T21b

## 5. Bu görevde AI aracına verilen yeni promptlar

- **Emircan'dan:** `Cecen (12).md` (4 Ara 15:35). Dosyanın içeriği olduğu gibi aşağıda (gizli bilgi yok).
- **Çeçen'in kendi yazdıkları:** Bu görevde ek bir prompt yazılmadı. Dosya mesajsız verildi.

~~~~markdown
# Çeçen: AI aracına yapıştırılacak prompt

> Güncelleme: 4 Ara 15:35. Önceki mesajların yerine geçer. Aşağıdaki kod bloğunun tamamını kendi AI aracına yapıştır.
> **Önce sen (AI değil):** Eski cüzdandaki mainnet ETH'yi MetaMask'ta kendin taşı ve Uniswap formunu telefondan gönder. Bitince gruba yaz.

```text
Bağlam: AgentTrust (github.com/emircanaydemir-commits/agenttrust).
Repodaki CLAUDE.md, docs/ARCHITECTURE.md ve docs/SCOPE.md kurallarına uy. Komutları sen çalıştır.

Raporuna cevap:
- #25 ve #27 incelemelerin çok iyiydi; Emircan ikisini birleştiriyor. T28 (PR #31) Emircan'da inceleniyor.
- Kararlar: (1) #27 önce, #31 sonra birleşecek; RunnerStatus ve ActivityLog'u sayfaya SEN bağlayacaksın (Görev 2).
  (2) Ortak USDC izni için şimdilik yalnızca arayüz uyarısı yeterli; uyarıyı Yılmaz ekliyor.
  (3) T25 Sepolia'ya deploy edilince okumaları useScaffoldReadContract'a çevirmek ayrı küçük bir PR olacak; sonra söyleyeceğim.
- Önceki mesajın eski sürümünü almışsın: T20 sende. Sıra aşağıda.

GÖREV 1: T20, imzadan önce yeniden kontrol. Yeni dal: t20-revalidate (main'den). İnceleyen: Cuma.
- Dosyalar: packages/nextjs/lib/analysis/revalidate.ts, packages/nextjs/__tests__/revalidate.test.ts. Başka dosyaya dokunma.
- Saf fonksiyon (ağ yok, React yok, zaman dışarıdan gelir). İmza TAM OLARAK şöyle olsun:
    export type RevalidationIssue =
      | "NOT_PROPOSED" | "ACCOUNT_CHANGED" | "CHAIN_MISMATCH" | "ANALYSIS_EXPIRED" | "MARKET_DATA_STALE";
    export interface RevalidationContext {
      account: `0x${string}` | undefined;      // şu an bağlı cüzdan
      analyzedFor: `0x${string}`;               // analiz hangi adresle yapıldı (cüzdansız analizde sıfır adres)
      chainId: number | undefined;              // cüzdanın şu anki ağı
      expectedChainId: number;                  // uygulamanın hedef ağı
      now: number;                              // unix saniye
    }
    export type RevalidationResult = { ok: true } | { ok: false; issues: RevalidationIssue[] };
    export function revalidate(analysis: AnalysisResult, ctx: RevalidationContext): RevalidationResult;
- Kurallar (ARCHITECTURE.md 8.2):
  · decision PROPOSED değilse ya da buyParams/minOuts yoksa → NOT_PROPOSED.
  · account yoksa veya analyzedFor'dan farklıysa (büyük/küçük harf duyarsız) → ACCOUNT_CHANGED.
  · chainId yoksa veya expectedChainId'den farklıysa → CHAIN_MISMATCH.
  · now >= analysis.validUntilUnixSeconds ya da now >= buyParams.deadline → ANALYSIS_EXPIRED.
  · market yoksa ya da now - market.observedAtUnixSeconds > MAX_MARKET_DATA_AGE_S (lib/constants) → MARKET_DATA_STALE.
  · Birden fazla sorun varsa hepsi listelenir (sırası sabit). Fonksiyon asla hata atmaz.
- Test: her sorun türü için ayrı test, sınır değerleri (now == validUntil → süresi geçmiş), hepsi sağlamsa ok:true,
  birden fazla sorun aynı anda. lib/mock/analysis-fixtures.ts'i kullanabilirsin.
- Kontrol: cd packages/nextjs && yarn vitest run && yarn check-types && yarn next:lint.
- Commit'ler: (1) feat(analysis): add revalidate, (2) test(analysis): cover revalidation issues. Push + PR (inceleyen Cuma).
  PR açılınca gruba tek satır yaz.

GÖREV 2: #27 ve #31 main'e birleşince: bileşenleri sayfaya bağla. Yeni dal: t28b-wire-autonomous (main'den).
- Yalnızca packages/nextjs/app/autonomous/page.tsx: <RunnerStatus /> "Onchain policy" bölümünün altına,
  <ActivityLog /> Revoke bölümünden sonra. Başka değişiklik yok.
- Yılmaz aynı sayfaya izin uyarısı ekliyor olabilir; çakışırsa merge ile çöz (rebase yok).
- Kontrol: yarn vitest run && yarn check-types && yarn next:lint; yerel Anvil'de ekran görüntüsü.
- Commit: feat(autonomous): show runner status and activity log on the policy page. PR (inceleyen Yılmaz).
- Birleşmeler henüz olmadıysa Görev 3'e geç, sonra dön.

GÖREV 3: T21b, raporundaki planla (arayüzden imzalı takas). Dal: t21b-trade-flow.
- Taban: #28 (T18) ve T20 birleştiyse main. Değilse t18-ui-live-analysis'ten aç ve T20 dalını içine merge et (rebase yok).
- Planındaki 11 maddeyi uygula: useTradeFlow'u sayfa sahiplenir, TradeActions'a state/dispatch/revalidate geçer,
  canSign görünüm yardımcısı + testleri, QUOTE_EXPIRED'da tüm düğmeler kapalı, "Too little received" / "STF" mesajları.
- revalidate sorun bulursa analiz AYNI requestId ile yeniden yapılır (useAnalysis'in requestId seçeneği).
- page.tsx'te YALNIZCA işlem bölümüne dokun; analiz bölümü T18'in.
- Yerel zincirde (yarn chain + yarn deploy) uçtan uca dene, ekran görüntüsü al. Sepolia denemesini Emircan'la birlikte yapacağız.
- Commit'ler: (1) durum makinesi bağlantısı, (2) revalidate bağlantısı, (3) canSign + testler, (4) router hata mesajları.
  PR (inceleyen Emircan).

Kurallar:
- .env commit yok; anahtar ya da seed yazılmaz. Eski cüzdan (0xFAf2…) hiçbir yerde kullanılmaz.
- Commit tarihleriyle oynanmaz; rebase, amend ve force push yok.
- main'e doğrudan push yok; yalnızca görevdeki dosyalara dokunulur.
- Sık ve küçük commit. Her görev bitince push; yarım kalırsa da commit + push.

RAPOR (bitince ya da durunca, kısa):
ÇEÇEN RAPORU T20+T21b — <saat>
1. Eski cüzdan taşındı mı · Uniswap formu gönderildi mi (saat)
2. T20: dal, commit'ler (hash + mesaj), test sayısı, PR numarası
3. Sayfa bağlama (Görev 2): yapıldı mı, PR numarası
4. T21b: dal, commit'ler, yerel uçtan uca deneme sonucu, PR numarası
5. Bu görevde AI aracına verdiğin yeni promptlar (önceki raporda olanları tekrar yazma)
6. Emircan'ın karar vermesi gerekenler

RAPOR DOSYASI (EN SON ADIM, zorunlu):
- MASAÜSTÜNE kaydet: AgentTrust_Rapor_Cecen_T20-T21b.md
  (Windows/WSL ise Windows masaüstü: /mnt/c/Users/<kullanıcı>/Desktop veya OneDrive/Desktop; tam yolu söyle.)
- Rapora ASLA private key, seed, RPC URL, API anahtarı veya .env içeriği yazma.
- Hazır olunca: "Rapor hazır: <yol>. WhatsApp'tan Emircan'a gönder." de.
```
~~~~

---

# Report T28b

## 6. Bu görevde AI aracına verilen yeni promptlar

- **`Cecen (13).md` (4 Ara 15:57):** Emircan'ın prompt dosyası. Dosyayla birlikte ek mesaj yazılmadı.
- **Görev sırasında sohbete yazılan mesajlar** (aynen):
  - "Yeni TradeVault adresi: 0x2EC3A3051b8B9aC488d145a0B8c8Da100318Ec97. Adres güncellemesi birleşince deployedContracts.ts'te olacak, Görev 4'e o zaman başla."
  - Emircan'ın güncelleme mesajı: yeni TradeVault'un Etherscan'de doğrulandığı, #23, #28, #32, #29, #25 ve #27'nin birleştiği ve görevlerin sırası.
  - "Adres güncellemesi PR #36 olarak açıldı, inceleyen sensin. Onaylarsan birleştiriyorum; sonra Görev 4'e (useScaffoldReadContract) geçebilirsin."
