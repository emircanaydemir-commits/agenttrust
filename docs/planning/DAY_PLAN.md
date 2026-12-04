# AgentTrust — Gün Gün Ana Plan

> Bu belge, hackathon boyunca **hangi gün neyin bitmiş olması gerektiğini** ve **neyin nereye yükleneceğini** gösteren ana şablondur. Mimari, görev dağılımı ve promptlar bu plana göre hazırlanacaktır.
> Tüm saatler İstanbul saatidir. Kodlama **3 Aralık 20:00**'de başlar, teslim **6 Aralık 20:00**'dir.

---

## Genel bakış

| Gün | Ana hedef | Gün sonu kontrol noktası |
|---|---|---|
| **3 Aralık (gündüz)** | Hazırlık: mimari, görev dağılımı, promptlar, test paraları | Herkes 20:00'de kodlamaya hazır |
| **3 Aralık gece → 4 Aralık sabah** | Repo kurulumu + test ağında ilk gerçek takas | 08:00: Uniswap takası çalışıyor mu? |
| **4 Aralık** | Her parça ayrı ayrı çalışır hâle gelir | 22:00: Gerçek TradeVault işlem linki + gerçek veriyle çalışan analiz API'si + örnek veriyle çalışan arayüz |
| **5 Aralık** | Parçalar birleştirilir, uçtan uca akış | **20:00: Ana akış baştan sona çalışıyor mu? (kesme noktası)** |
| **6 Aralık** | Düzeltme, video, teslim | 18:00: Teslim paketi hazır · 20:00: Teslim |
| **6 Aralık gece** | Jüri 1. tur | 23:00: Sunuma hazır |
| **10 Aralık** | Sonuçlar | — |

---

## Ortak kurallar (her gün geçerli)

- **Günlük toplantılar:** 09:00, 15:00 ve 21:00'de en fazla 15 dakika. Gündem: Ne bitti? Ne takıldı? Sıradaki ne?
- **Commit:** Her çalışan adımda küçük bir commit atılır. Gün boyunca commit atmayan kalmasın (hackathon kuralı).
- **Engel kuralı:** Bir konuda **1 saatten fazla takılan** hemen gruba yazar.
- **Güvenlik:** Private key, seed phrase ve API anahtarları repoya ve yapay zekâ araçlarına **asla** konmaz. Sadece test cüzdanı kullanılır.
- **Durum takibi:** Her görev bitince ortak takip listesine (grup mesajı veya GitHub Issues) "bitti + kanıt" yazılır. Kanıt: ekran görüntüsü, test çıktısı veya işlem linki.

---

## 3 Aralık — Hazırlık günü (kod yazılmaz)

> From Scratch kuralı nedeniyle **20:00'den önce proje kodu yazılmaz.** Plan, belge, prompt hazırlamak ve araştırma yapmak serbesttir.

### Sabah (09:00 – 13:00)
- [ ] Herkesin başvurusu kabul edildi mi, stake yatırıldı mı kontrol et (ETHGlobal paneli)
- [ ] Herkes takımda mı kontrol et (davet kodu: `vzw3c`)
- [ ] **Ana mimari** tamamlanır
- [ ] Her kişi bir **test cüzdanı** oluşturur (gerçek parası olan cüzdan kullanılmaz)
- [ ] Faucet'ten test ETH alınır (ethglobal.com/faucet)

### Öğleden sonra (13:00 – 17:00)
- [ ] **Görev dağılımı** tamamlanır
- [ ] **Promptlar** hazırlanır
- [ ] Yeni, kısa **CLAUDE.md** hazırlanır (metin olarak, repoya 20:00'de eklenir)
- [ ] Test ağı adayları araştırılır: Uniswap'ın resmi adres listesinde router, token ve havuz bilgisi
- [ ] Test USDC'nin nereden bulunacağı araştırılır
- [ ] Herkesin bilgisayarında gerekli araçlar kurulu mu kontrol edilir

### 17:00 – 18:00 · Uniswap oturumu
- [ ] Ekipten en az iki kişi canlı izler, not alır
- [ ] Sorulacak sorular önceden hazırlanır: hangi test ağı önerilir, test USDC nereden bulunur, hangi router tavsiye edilir

### 18:00 – 20:00 · Son kararlar
- [ ] **Test ağı kararı**
- [ ] **Router kararı** (öncelik SwapRouter02; gerekiyorsa Universal Router + Permit2)
- [ ] **Piyasa veri sağlayıcısı kararı**
- [ ] Router ve test ağına bağlı promptlar güncellenir
- [ ] Herkes ilk promptunu ve görevini bilir

**Gün sonu kontrol noktası:** 20:00'de herkes bilgisayar başında, ilk görevini biliyor ve test cüzdanında test ETH var.

---

## 3 Aralık 20:00 → 4 Aralık 08:00 — İlk gece

### 20:00 – 20:30 · Paralel başlangıç (kimse beklemez)
| Kişi | 20:00'de ne yapıyor? |
|---|---|
| Emircan | Public GitHub reposu, hazır şablon, `CLAUDE.md`, `.gitignore` (`.env` dahil), boş `FEEDBACK.md`, ilk commit |
| Çeçen | **Doğrudan Uniswap takası** (`cast` komutlarıyla, repo gerekmez) |
| Cuma | Fiyat test vektörlerinin JSON dosyası |
| Yılmaz | Ajan fonksiyonlarının iskeleti |

### 20:30 – 21:00 · Repo hazır
- [ ] Herkes repoyu indirip çalıştırır
- [ ] **Ortak veri formatları ve kontrat fonksiyon imzası** (önceden hazırlanmış metinler) repoya eklenir ve kilitlenir
- [ ] Herkes kendi hazırlığını repoya taşıyıp commit'ler

### 21:00 – 08:00 · Paralel çalışma
| İş | Hedef |
|---|---|
| Uniswap / test ağı | Doğrulanmış ağ + rota bilgisi, **aynı rotadan** teklif ve **doğrudan bir test takası** |
| Kontrat | TradeVault iskeleti, sahte router ile ilk testler |
| Ajanlar | Üç ajan sahte veriyle oy veriyor, oylama kuralı testleri geçiyor |
| Arayüz | Koşul formu ve ajan kartları sahte veriyle görünüyor |

- [ ] Uniswap kullanırken karşılaşılan her sorun **anında `FEEDBACK.md`'ye** not edilir
- [ ] Gece nöbetleşe çalışılır; Uniswap sorumlusu ilk 12 saatte ulaşılabilir olmalı

**Kontrol noktası — 4 Aralık 08:00:**
- [ ] **Doğrudan Uniswap takasının işlem linki var mı?**
- Varsa: Plan aynen devam eder.
- Yoksa: **Yedek plana geçilir:** başka test ağı/rota → kendi test havuzumuz → engeli açıkça raporlama.

---

## 4 Aralık — Parçalar çalışır hâle gelir

### Gün içinde tamamlanması gerekenler
- [ ] **TradeVault test ağına yüklenir (deploy).** Kontrat adresi gruba ve README'ye yazılır
- [ ] TradeVault testleri geçiyor (fiyat sınırı, minimum çıktı, yalnızca imzalayan kullanıcı)
- [ ] **TradeVault üzerinden ilk gerçek test takası** yapılır → işlem linki kaydedilir
- [ ] Üç ajan **gerçek piyasa verisi** ile çalışıyor
- [ ] Oylama kuralı tüm kabul örneklerinde doğru sonuç veriyor
- [ ] Arayüz: cüzdan bağlama, koşul formu, ajan kartları, karar ekranı
- [ ] **ETHGlobal panelinde proje sayfası oluşturulur** (isim, kısa açıklama, repo linki). Son güne bırakılmaz.

### Etkinlikler
- 18:00 · ENSv2 oturumu (isteğe bağlı)
- **21:00 · Geri bildirim oturumu:** Projeyi kısaca anlatıp jüri gözüyle yorum alın

**Gün sonu kontrol noktası — 22:00:** Gerçek TradeVault işlem linki + gerçek veriyle çalışan analiz API'si + örnek veriyle çalışan arayüz.
- [ ] Kontrat test ağında, adresi biliniyor ve TradeVault üzerinden gerçek takasın işlem linki var
- [ ] `/api/analyze` gerçek piyasa verisi ve gerçek teklifle çalışıyor
- [ ] Arayüz örnek veriyle çalışıyor (API ve kontrata tam bağlantı 5 Aralık işi)

---

## 5 Aralık — Birleştirme günü

### Sabah – öğlen
- [ ] Arayüz ↔ ajanlar bağlanır (gerçek analiz sonucu ekranda)
- [ ] Arayüz ↔ TradeVault bağlanır (izin verme + imzalama + takas)
- [ ] İzin sonrası yeniden kontrol çalışıyor
- [ ] Sonuç ekranı ve karar özeti çalışıyor

### Öğleden sonra
- [ ] **Uçtan uca test:** Koşul gir → ajanlar → onay → izin → imza → takas → sonuç
- [ ] Demo sahnesi 2: Cost vetosunda hiç işlem gönderilmiyor
- [ ] Demo sahnesi 3: Fiyat sınırı aşılınca TradeVault reddediyor (test çıktısıyla)
- [ ] README'nin ilk taslağı yazılır

### 🔴 20:00 · KESME NOKTASI
- [ ] **Ana akış baştan sona çalışıyor mu?**
- **Evet:** Ekip onay verirse otonom moda başlanır. Diğerleri hata düzeltmeye devam eder.
- **Hayır:** "Vakit kalırsa" listesindeki her şey iptal. Herkes ana akışı düzeltmeye odaklanır.

### Gece
- [ ] Hata düzeltme
- [ ] (Ana akış çalışıyorsa) otonom mod
- [ ] Video senaryosu yazılır

---

## 6 Aralık — Teslim günü

### 08:00 · Özellik dondurma
- Yeni özellik eklenmez. Sadece hata ve entegrasyon düzeltmeleri yapılır.
- Otonom mod bu saate kadar çalışmıyorsa bırakılır.

### 08:00 – 14:00 · Son düzeltmeler
- [ ] Uçtan uca akış birkaç kez baştan test edilir
- [ ] Demoda kullanılacak test cüzdanında yeterli test ETH ve test USDC var
- [ ] Ekip dışından biri uygulamayı ilk kez kullanıp denesin

### 14:00 · Kod dondurma
- Bundan sonra uygulama kodu ve kontrat değişmez.

### 14:00 – 18:00 · Teslim paketi

| İş | Nereye? |
|---|---|
| Son kod ve commit'ler | **GitHub (public repo)** |
| README: proje açıklaması, nasıl çalıştırılır, kontrat adresi, örnek işlem linki, **Uniswap kullanılan kod satırlarına linkler** | **GitHub repo** |
| `FEEDBACK.md` tamamlanır | **GitHub repo** |
| Demo videosu (2–4 dk, **hızlandırma yok**) | **ETHGlobal proje sayfası** (platformun istediği şekilde) |
| Uniswap Developer Feedback Form (içinde `FEEDBACK.md` linki) | **developers.uniswap.org/hackathon-feedback** |
| Proje açıklaması, ekran görüntüleri, sponsor seçimi (en fazla 3) | **ETHGlobal proje sayfası** |

### 18:00 · Ekip içi teslim hedefi
- [ ] Yukarıdaki tablonun tamamı bitti
- [ ] Repo public mi, `.env` repoda yok mu son kez kontrol edildi
- [ ] Proje ETHGlobal'da **teslim edildi**

### 20:00 · Resmî teslim son saati
- 18:00 ile 20:00 arası sadece yedek süredir. Son dakikaya kalınmaz.

### 23:00 · Jüri 1. tur
- [ ] Sunumu yapacak kişi(ler) belli
- [ ] Uygulama çalışır hâlde açık
- [ ] Jüri soruları ve cevapları gözden geçirildi

---

## 10 Aralık — Sonuçlar
- [ ] Sonuçlar takip edilir
- [ ] Repo ve video, portföy için düzenlenir

---

## Neyin nereye yükleneceği (özet)

| Ne? | Nereye? | En geç ne zaman? |
|---|---|---|
| Kod | GitHub public repo | Sürekli, son commit 6 Ara 14:00 |
| TradeVault kontratı | Seçilen test ağı | 4 Ara gece |
| Kontrat adresi + örnek işlem linki | README | 5 Ara |
| `FEEDBACK.md` | GitHub repo | Sürekli güncellenir, son hali 6 Ara 18:00 |
| Proje sayfası | ETHGlobal paneli | Oluşturma 4 Ara, tamamlama 6 Ara 18:00 |
| Demo videosu | ETHGlobal proje sayfası | 6 Ara 18:00 |
| Uniswap geri bildirim formu | developers.uniswap.org/hackathon-feedback | 6 Ara 18:00 |
