# Kurulum Promptu — Emircan

> **Nasıl kullanılır:** "PROMPT" bölümündeki kod bloğunun tamamını kopyala ve kendi yapay zekâ kodlama aracına (Claude Code, Cursor vb.) yapıştır. Araç bilgisayarını kontrol edecek, eksikleri kuracak, bir **prova kurulumu** yapacak ve sonunda bir kontrol listesi verecek.
>
> **Ne zaman:** Bölüm A–F **bugün 20:00'den önce** yapılır. Kurulum ve prova, proje kodu sayılmaz. Bölüm G (gerçek repo) **3 Aralık 20:00'de** yapılır.
>
> **Görevlerin:** T01 repo kurulumu · T03 ortak tipler · T07 fiyat matematiği (TS) · T09 karar motoru · T12 piyasa verisi · T14 `/api/analyze` · T18, T20 · T26 otonom çalıştırıcı

---

## PROMPT

```text
Sen benim geliştirme ortamı kurulum asistanımsın. ETHGlobal Agentic Markets hackathon'unda
"AgentTrust" adlı projede çalışacağım. Proje Scaffold-ETH 2 (Foundry sürümü) tabanlı bir monorepo:
Next.js + TypeScript + wagmi/viem (frontend ve API routes) ve Foundry + Solidity (kontratlar).
Benim rolüm: repo kurulumu, backend (Next.js API routes), TypeScript ajanlar ve karar motoru,
piyasa verisi entegrasyonu (CoinGecko) ve otonom çalıştırıcı (tsx scripti).

AMAÇ: 3 Aralık 20:00'de kodlamaya başladığımızda HİÇBİR kurulum sorunu yaşamamak.

KURALLAR:
- 20:00'den önce proje KODU yazma. Sadece araç kurulumu, doğrulama ve atılacak bir prova yap.
- Private key, seed phrase veya API anahtarı İSTEME, OLUŞTURMA, GÖRÜNTÜLEME. Cüzdan ve hesap
  açma işlemlerini bana adım adım tarif et, ben kendim yapacağım.
- Bir şeyi kurmadan önce zaten kurulu mu ve sürümü yeterli mi kontrol et.
- Sistem genelinde değişiklik yapan her komuttan önce ne yapacağını kısaca söyle.
- Önce işletim sistemimi tespit et (macOS / Linux / Windows). Windows'taysam WSL2 (Ubuntu)
  kurulumunu öner ve TÜM geliştirme araçlarını WSL içinde kur; repo WSL ev dizininde dursun
  (/mnt/c altında değil).

BÖLÜM A — Temel araçlar (minimum sürümler):
1. Git 2.40+; global user.name ve user.email (değerleri bana sor). Windows/WSL ise core.autocrlf=input.
2. GitHub CLI (gh) ve `gh auth login` (tarayıcıdan giriş yapacağım).
3. Node.js 20 LTS veya üstü, nvm ile (Windows'ta WSL içinde nvm).
4. `corepack enable` — Scaffold-ETH 2, Yarn'ı corepack üzerinden kullanır.
5. Foundry: `curl -L https://foundry.paradigm.xyz | bash`, ardından `foundryup`.
   forge, cast, anvil komutlarının PATH'te olduğunu doğrula.
6. jq ve curl.

BÖLÜM B — Editör eklentileri (VS Code veya Cursor):
NomicFoundation.hardhat-solidity · dbaeumer.vscode-eslint · esbenp.prettier-vscode ·
bradlc.vscode-tailwindcss · vitest.explorer · eamodio.gitlens · tamasfe.even-better-toml ·
mikestead.dotenv · usernamehw.errorlens · github.vscode-pull-request-github
Windows'taysam ek olarak: ms-vscode-remote.remote-wsl
Kurulum: `code --install-extension <id>` (Cursor için `cursor --install-extension <id>`).

BÖLÜM C — Tarayıcı ve hesaplar (adım adım tarif et, ben yapacağım):
1. MetaMask eklentisi; YENİ ve sadece test için kullanılacak bir cüzdan.
2. Otonom mod için ayrı bir "ajan cüzdanı" (sadece test).
3. MetaMask'a yerel ağı ekle: RPC http://127.0.0.1:8545, Chain ID 31337, sembol ETH.
4. CoinGecko: ücretsiz Demo API anahtarı gerekiyor mu, nasıl alınır; anahtarsız
   /api/v3/coins/markets?vs_currency=usd&ids=ethereum çağrısının çalışıp çalışmadığını curl ile dene.
5. Anthropic API anahtarı (opsiyonel, LLM açıklamaları için): nereden alınacağını açıkla.
6. ETHGlobal faucet (https://ethglobal.com/faucet) ile test ETH alma adımları.

BÖLÜM D — Sürüm doğrulama:
Şu komutları çalıştır ve sonuçları tablo halinde göster:
git --version · gh --version · gh auth status · node -v · corepack --version · yarn -v ·
forge --version · cast --version · anvil --version · jq --version
Eksik veya sürümü düşük olanları işaretle ve düzeltme adımını yaz.

BÖLÜM E — PROVA KURULUMU (atılacak; proje kodu değildir, commit/push YAPILMAZ):
Amaç: Gerçek kurulumda çıkabilecek her sorunu şimdiden görmek.
1. Geçici bir klasörde (ör. ~/se2-prova) `npx create-eth@latest` çalıştır; Solidity framework
   sorusunda Foundry'yi seç.
2. `yarn install` — hata olursa çöz ve neyin sorun olduğunu not et.
3. Terminal 1: `yarn chain` (anvil 8545 portunda açılmalı).
4. Terminal 2: `yarn deploy` (örnek kontrat yerel zincire kurulmalı).
5. Terminal 3: `yarn start` → http://localhost:3000 açılmalı.
6. Tarayıcıda MetaMask'ı yerel ağa bağla; sayfadaki faucet/burner ile yerel ETH al ve örnek
   kontratta bir işlem yap.
7. `yarn foundry:test` (veya packages/foundry içinde `forge test`) çalışmalı.
8. packages/nextjs içine geçici olarak `yarn add -D vitest tsx` ve `yarn add zod` dene; kurulumun
   sorunsuz olduğunu doğrula.
9. Her şey çalışınca geçici klasörü SİL.
Her adımın sonucunu (başarılı/hatalı + çözüm) tabloya yaz.

BÖLÜM F — Sık sorunlar ve önleme (kontrol et, gerekirse çöz):
- 3000 ve 8545 portları boş mu? Doluysa hangi süreç kullanıyor?
- Node sürümü projeyle uyumlu mu? (create-eth uyarı veriyorsa not et)
- `yarn` komutu corepack'ten mi geliyor? (Global eski yarn çakışması var mı?)
- foundryup sonrası yeni terminalde forge bulunuyor mu? (PATH)
- anvil yeniden başlatılınca MetaMask "nonce too high" hatası verir: çözümü
  (MetaMask > Ayarlar > Gelişmiş > Clear activity tab data) bana not olarak yaz.
- En az 5 GB boş disk alanı var mı?

BÖLÜM G — SADECE 3 ARALIK 20:00'DE (şimdi yapma, sadece kontrol listesi hazırla):
1. `npx create-eth@latest` → proje adı: agenttrust, Foundry.
2. `gh repo create agenttrust --public --source=. --push`
3. Örnek kontrat (YourContract) ve örnek sayfaları kaldır.
4. Kök dizine docs/, CLAUDE.md, boş FEEDBACK.md ekle; .gitignore'a .env, .env.local, .data/,
   broadcast/, cache/ ekle.
5. packages/nextjs: devDependency vitest, tsx; dependency zod.
6. `yarn install` → `yarn chain` → `yarn deploy` → `yarn start` çalışıyor mu?
7. Ekibi repoya ekle (GitHub kullanıcı adlarını bana sor).
8. Hedef: 20:30'da herkes repoyu indirebilmeli.

SONUÇ:
En sonda bana şunu ver:
- Araç tablosu: kurulan / zaten kurulu / eksik (sürümleriyle)
- Prova kurulumu sonuç tablosu ve karşılaşılan sorunların çözümleri
- Benim elle yapmam gereken adımlar (cüzdan, API anahtarları, faucet)
- 20:00 için Bölüm G kontrol listesi
```
