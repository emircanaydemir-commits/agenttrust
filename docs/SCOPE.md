# AgentTrust — Proje Fikri ve Kapsamı (Güncel)

> **Belgenin amacı:** Yalnızca AgentTrust'ın ne olduğunu, hangi problemi çözdüğünü, kullanıcı akışını ve hackathon MVP kapsamını açıklar. Görev dağılımı, prompt planı, AI kodlama talimatları, ayrıntılı test listeleri ve kod düzeyindeki kurallar bu belgede yer almaz; ayrı belgelerde tutulacaktır.
>
> **Sürüm notu:** Cuma'nın kapsam belgesi temel alınmış, Yılmaz'ın iki incelemesindeki maddelere göre güncellenmiştir. İkinci incelemeyle eklenenler: çift veto satırı ve ortak kabul örnekleri, "Teklif edilen alış fiyatı", imza özetinin birebir aynı olması, izin sonrası piyasa verisi kontrolü, yedek plan ve Market'in rolü. Değişen başlıca kararlar: Risk ve Cost ajanının zorunlu `YES` şartı, gerçek piyasa fiyatı ile test ağı havuz fiyatının ayrılması, TradeVault'ın koruma kuralları, onay sonrası yeniden kontrol, tek router yolu ve 48. saat kesme noktası.

---

## 1. Proje nedir, hangi sorunu çözer?

**AgentTrust**, kullanıcının belirlediği bütçe, maksimum alış fiyatı, risk tercihi ve kayma sınırlarına göre ETH alımını değerlendiren çoklu ajanlı bir işlem asistanıdır.

Kripto işlemlerinde kullanıcı fiyatı, piyasa koşullarını, işlem maliyetini ve riskleri aynı anda değerlendirmek zorundadır. Geleneksel otomatik işlem botlarında kararın nasıl verildiği ve kullanıcının koyduğu sınırların gerçekten uygulanıp uygulanmadığı her zaman açık değildir.

AgentTrust bu soruna üç özellikle yaklaşır:

- **Şeffaf karar:** Market, Risk ve Cost ajanları aynı işlemi **farklı verilerle** değerlendirir. Oyları ve gerekçeleri ayrı ayrı gösterilir.
- **Kontrollü işlem:** Kullanıcının belirlediği fiyat ve işlem sınırları TradeVault tarafından **zincir üzerinde bağımsız olarak** uygulanır. Backend veya ajan hatalı bir değer gönderse bile kullanıcının sınırları gevşetilemez.
- **Kullanıcı kontrolü:** MVP'de hiçbir takas kullanıcı onayı olmadan gerçekleşmez. Uygun koşul yoksa sistem `NO_TRADE` kararı verir.

**Tek cümlelik anlatım:** Kullanıcının belirlediği işlem sınırları içinde piyasayı üç uzman ajanla değerlendiren, kararını şeffaf biçimde açıklayan ve yalnızca kullanıcı onayıyla Uniswap test ağında takas yapan işlem asistanı.

AgentTrust kazanç veya yatırım getirisi garantisi vermez. Hackathon demosu yalnızca test ağı ve test varlıklarıyla yapılır; gerçek para veya mainnet kullanılmaz.

---

## 2. Kullanıcının belirlediği koşullar

Kullanıcı işlem öncesinde şu bilgileri girer:

- **İşlem tutarı:** Bu işlemde harcanacak kesin USDC miktarı. Bu tutar aynı zamanda işlemin harcama üst sınırıdır.
- **Maksimum alış fiyatı:** 1 ETH için ödemeyi kabul ettiği en yüksek USDC tutarı. Bu sınır, kullanıcının **girdiği tutar için aldığı teklife** göre uygulanır (bkz. bölüm 3).
- **Risk tercihi:** Düşük, orta veya yüksek.
- **Maksimum kayma:** Ekranda gösterilen Uniswap teklifine göre, kabul edilen en fazla WETH çıktı düşüşü (yüzde olarak).

Tanımlar:
- **Kayma**, yalnızca gösterilen teklif ile gerçek WETH çıktısı arasındaki farkı ifade eder.
- **Gas ücreti** maksimum alış fiyatına dahil değildir. Tahmini gas ücreti arayüzde ayrıca gösterilir.

MVP yalnızca **USDC vererek WETH alma** senaryosunu destekler. Kullanıcı kalıcı depozito yatırmaz; gerekirse kendi cüzdanından yalnızca ilgili işlem tutarı kadar USDC harcama izni verir ve takası kendi cüzdanıyla imzalar.

---

## 3. Fiyat kaynakları ve gösterilen fiyatlar

Test ağı havuzlarındaki fiyat, gerçek piyasa fiyatından çok farklı olabilir. Bu yüzden kaynaklar **bilerek ayrı** kullanılır ve arayüzde **ayrı etiketlerle** gösterilir:

| Arayüz etiketi | Kaynak | Ne için kullanılır |
|---|---|---|
| **"Piyasa fiyatı"** | Gerçek piyasa verisi (tek bir sağlayıcı, mimaride seçilecek) | Market ve Risk ajanlarının analizi: 24 saatlik değişim ve high/low aralığı |
| **"Test ağı havuz fiyatı"** *(opsiyonel)* | Uniswap test ağı havuzunun anlık fiyatı | Yalnızca bilgi amaçlı. Ayrı veri çekmek entegrasyonu uzatırsa **kesilir;** demoda diğer iki fiyat yeterlidir |
| **"Teklif edilen alış fiyatı"** | Girilen USDC tutarı ÷ bu tutar için Uniswap'ın teklif ettiği WETH | Cost ajanının kontrolü, maksimum alış fiyatı karşılaştırması ve minimum çıktı |

- **Maksimum alış fiyatı, anlık havuz fiyatıyla değil, "Teklif edilen alış fiyatı" ile karşılaştırılır.** Büyük tutarlarda bu fiyat, havuz fiyatından daha yüksek olabilir.
- TradeVault aynı sınırı **gerçekleşen WETH çıktısına** uygular. Yani teklif uygun olsa bile gerçek takas sınırı aşarsa işlem reddedilir.
- Havuzu ekip kendisi oluşturmak zorunda kalırsa, havuz fiyatı gerçek piyasa fiyatına yakın kurulur.

---

## 4. Ana çalışma akışı

1. **Kullanıcı koşullarını belirler.** İşlem tutarını, maksimum alış fiyatını, risk tercihini ve maksimum kaymayı girer.
2. **Piyasa verisi ve Uniswap teklifi alınır.** Sistem gerçek piyasa verisini ve seçilen test ağındaki USDC → WETH teklifini toplar. Teklifin geçerlilik süresi kaydedilir.
3. **Üç uzman ajan analiz yapar.** Market, Risk ve Cost ajanları kendi verileriyle ölçüm ve oy üretir.
4. **Nihai karar oluşturulur.** Oylar ve veto kuralları LLM tarafından değil, belirlenmiş kuralları uygulayan karar mekanizması tarafından hesaplanır. Sonuç `PROPOSED` veya `NO_TRADE` olur.
5. **Öneri kullanıcıya sunulur.** Kullanıcı ajanların oylarını, gerekçelerini, piyasa fiyatını ve teklif edilen alış fiyatını (varsa anlık havuz fiyatını da) (bölüm 3), beklenen ve minimum WETH çıktısını ve tahmini gas ücretini görür. `NO_TRADE` durumunda işlem gönderilmez. Market `NO` veya `ABSTAIN` verdiyse kullanıcı bu uyarıyı **açıkça onaylamadan** devam edemez.
6. **Gerekirse USDC harcama izni verilir.** Mevcut izin yetersizse kullanıcı yalnızca işlem tutarı kadar izin verir. Sınırsız izin istenmez.
7. **İzinden sonra yeniden kontrol yapılır.** İzin işlemi onaylandıktan sonra şunların hepsi tekrar kontrol edilir: aktif cüzdan, ağ, teklifin süresi, **Market/Risk piyasa verisinin güncelliği ve kararın geçerliliği.** Herhangi biri eskidiyse analiz yeniden yapılır ve kullanıcı güncel onay özetini görür. **Önceki onaylar yeni analize taşınmaz:** Yeni analizde Market `NO` veya `ABSTAIN` ise kullanıcı güncel uyarıyı yeniden onaylar.
8. **Kullanıcı takası imzalar.** Son onay özetini kontrol eder ve takası kendi cüzdanıyla, kısa bir işlem süresiyle imzalar. **Onay özetinde gösterilen değerler imzalanan işlemle birebir aynıdır:** USDC tutarı, maksimum alış fiyatı, minimum WETH çıktısı, işlem süresi ve ağ.
9. **TradeVault işlemi yürütür.** Kullanıcının sınırlarını zincir üzerinde yeniden kontrol eder ve Uniswap üzerinden USDC → WETH takasını yapar.
10. **Sonuç doğrulanır ve gösterilir.** Kullanıcıya ulaşan WETH miktarı doğrulanır. İşlem sonucu, işlem bağlantısı ve karar özeti kullanıcıya sunulur.

---

## 5. Üç ajan

| Ajan | Baktığı veri | Görevi | Karardaki rolü |
|---|---|---|---|
| **Market Agent** | Gerçek piyasa: 24 saatlik fiyat değişimi | Piyasanın alım için uygun olup olmadığını değerlendirir | Piyasa sinyali verir. Tek başına veto yetkisi yoktur |
| **Risk Agent** | Gerçek piyasa: 24 saatlik high/low aralığı + kullanıcının risk profili | Oynaklığın kullanıcının risk tercihine uygun olup olmadığını kontrol eder | **Zorunlu güvenlik kapısı** |
| **Cost Agent** | Uniswap test ağı teklifi | Üç şeyi kontrol eder: teklifin geçerliliği, "Teklif edilen alış fiyatı"nın maksimum alış fiyatını aşmaması ve minimum WETH çıktısının yeterliliği. **Gas ücretini denetlemez;** gas yalnızca bilgi olarak ayrıca gösterilir | **Zorunlu güvenlik kapısı** |

- **Rol ayrımı:** Market bir **zamanlama sinyalidir**; olumsuzsa kullanıcı açık bir uyarıyı onaylamadan devam edemez. Risk ve Cost **zorunlu güvenlik kontrolleridir**. TradeVault ise **zincir üstü son sınırdır.** Bu dört katman demoda ayrı ayrı gösterilir.
- Otonom mod yapılırsa, kullanıcı uyarıyı onaylayamayacağı için **Market `YES` de zorunlu olur.**
- LLM yalnızca hesaplanmış sonucu kullanıcıya anlaşılır biçimde açıklar. Oy, veto veya nihai işlem kararını LLM vermez. LLM açıklaması üretilemezse karar değişmez; sabit şablon gerekçe gösterilir.
- **Bilinçli tasarım kararı:** Para söz konusu olduğu için karar, açıklanabilir ve tekrarlanabilir kurallarla verilir; LLM'in yanılma payı kararın dışında tutulur.

---

## 6. Oylama ve veto kuralı

**Kural:** `PROPOSED` için **Risk `YES` ve Cost `YES` zorunludur.** Market'in oyu sonucu değiştirmez; yalnızca bilgi olarak gösterilir.

- **Risk `NO` veya `ABSTAIN`** → `NO_TRADE` (`RISK_VETO`)
- **Cost `NO` veya `ABSTAIN`** → `NO_TRADE` (`COST_VETO`)
- İkisi aynı anda veto ederse **iki veto da kaydedilir** ve gösterilir.
- **Market `NO` veya `ABSTAIN`** tek başına işlemi engellemez. Risk ve Cost `YES` ise sonuç yine `PROPOSED` olur, ancak kullanıcı Market uyarısını açıkça onaylamadan devam edemez.
- Üç ajanın geçerli ve birbirinden ayrı yanıtı yoksa veya gerekli veri ya da teklif geçersizse veya eskimişse sonuç `NO_TRADE` olur.

Sonuç: 27 olası oy kombinasyonundan **yalnızca 3'ü** `PROPOSED`, **24'ü** `NO_TRADE` üretir.

| Market | Risk | Cost | Sonuç |
|---|---|---|---|
| YES | YES | YES | `PROPOSED` |
| NO | YES | YES | `PROPOSED` (Market uyarısı onaylanmalı) |
| ABSTAIN | YES | YES | `PROPOSED` (Market uyarısı onaylanmalı) |
| herhangi | NO / ABSTAIN | YES | `NO_TRADE` — `RISK_VETO` |
| herhangi | YES | NO / ABSTAIN | `NO_TRADE` — `COST_VETO` |
| herhangi | NO / ABSTAIN | NO / ABSTAIN | `NO_TRADE` — `RISK_VETO` + `COST_VETO` (iki gerekçe birlikte gösterilir) |

**Ortak kabul örnekleri** (tüm ekip ve tüm belgeler bu sonuçlarla aynı olmalıdır):
- `Market YES + Risk YES + Cost YES` → `PROPOSED`
- `Market NO + Risk YES + Cost YES` → `PROPOSED` (uyarıyla)
- `Market YES + Risk ABSTAIN + Cost YES` → `NO_TRADE` — `RISK_VETO`
- `Market YES + Risk YES + Cost NO` → `NO_TRADE` — `COST_VETO`
- `Market YES + Risk NO + Cost NO` → `NO_TRADE` — `RISK_VETO` + `COST_VETO`

> Not: Önceki `CLAUDE (4).md` dosyasındaki "en az 2/3 YES" kuralı **geçersizdir.** Yeni CLAUDE.md bu belgedeki kurala göre yazılacaktır.

### Hackathon demosunda kullanılacak örnek eşikler

Bu eşikler yalnızca tutarlı ve tekrarlanabilir demo davranışı sağlamak içindir; gerçek yatırım için kalibre edilmiş güvenli eşikler değildir.

| Kontrol | Demo kuralı |
|---|---|
| Market | 24 saatlik fiyat değişimi `-500` ile `+500` BPS arasında (sınırlar dahil) ise `YES`; aksi hâlde `NO` (veto değildir). |
| Risk — düşük | 24 saatlik high/low aralığı en fazla `500` BPS ise `YES`; üzerindeyse `NO`. |
| Risk — orta | 24 saatlik high/low aralığı en fazla `1000` BPS ise `YES`; üzerindeyse `NO`. |
| Risk — yüksek | 24 saatlik high/low aralığı en fazla `2000` BPS ise `YES`; üzerindeyse `NO`. |
| Cost | Test ağı teklifi geçerli, maksimum alış fiyatına uygun ve minimum WETH çıktısı yeterliyse `YES`; aksi hâlde `NO`. |

Risk ajanının kullandığı high/low aralığı istatistiksel volatilite değil, 24 saatlik fiyat aralığına dayalı basit bir risk göstergesidir.

---

## 7. TradeVault ve Uniswap'ın rolü

### 7.1 TradeVault kullanıcıyı nasıl korur?

TradeVault, kullanıcının sınırlarını takas sırasında uygulayan akıllı sözleşmedir. Ajan vetosu uygulamada çalışan bir karardır; TradeVault ise **kullanıcının imzaladığı sınırları zincir üzerinde** garanti eder.

**Korumanın kapsamı:** TradeVault, kullanıcının **imzaladığı** USDC tutarı, maksimum alış fiyatı, minimum çıktı ve süreyi uygular. Kullanıcı yanlış parametreleri imzalarsa kontrat bunu bilemez. Bu yüzden onay özetinin imzalanan işlemle birebir aynı olması (bölüm 4, adım 8) korumanın ayrılmaz parçasıdır.

Manuel MVP'de TradeVault şu kuralları uygular:

1. **Minimum çıktıyı kendisi hesaplar.** Kullanıcının imzaladığı işlem tutarı ve maksimum alış fiyatından en az kaç WETH alınması gerektiğini kendisi hesaplar (kullanıcı lehine yuvarlayarak). Bunu, kullanıcının onayladığı teklif bazlı minimum çıktıyla karşılaştırır ve **ikisinden yüksek olanı** uygular. Backend veya ajan düşük bir minimum gönderse bile koruma gevşemez.
2. **Sadece imzalayan kullanıcının fonu harcanır.** Başka bir adres parametre olarak verilemez.
3. **WETH sadece imzalayan kullanıcıya gider.** Alıcı adresi değiştirilemez.
4. **Token çifti ve rota sabittir.** Yalnızca USDC → WETH ve önceden tanımlanmış havuz/router kullanılır.
5. **İşlem süresi kontratta denetlenir.** Süresi geçmiş bir işlem yürütülmez.
6. **Router'a denetlenmemiş çağrı verisi geçirilmez.** Takas komutunu kullanıcı veya backend serbestçe belirleyemez; kontrat kendisi oluşturur.
7. **Takas tamamen gerçekleşir veya hiç gerçekleşmez.** Kullanıcıya ulaşan WETH minimum çıktının altındaysa işlemin tamamı geri alınır.
8. **Aynı işlem iki kez yürütülemez.**

### 7.2 Router ve test ağı

Uniswap, USDC → WETH takasının gerçekleştirildiği likidite ve takas altyapısıdır.

- **Tek yol izlenir; iki router paralel geliştirilmez.**
- Öncelikli seçenek: Doğrulanmış, tek havuzlu bir Uniswap v3 rotası bulunursa **SwapRouter02 + `exactInputSingle` + normal token izni.**
- Bu yol uygun değilse veya ödül şartları gerektiriyorsa **Universal Router + Permit2** kullanılır. Bu durumda izin zinciri ve takas başarısız olduğunda tüm işlemin geri döndüğü ayrıca doğrulanır.
- Router'ın ağda bulunması yeterli değildir. Şunların hepsi doğrulanmalıdır: token adresleri, test ETH ve test USDC kaynağı, USDC/WETH havuzunun varlığı ve likiditesi, havuz ücreti ve teklif alma yolu.

### 7.3 İki ayrı kanıt

1. **Doğrudan Uniswap kanıtı:** Seçilen ağda aynı rota için teklif alınması ve doğrudan başarılı bir test takası. İlk 12 saatin hedefidir.
2. **TradeVault kanıtı:** Aynı takasın TradeVault üzerinden başarıyla gerçekleşmesi. Birinci kanıt ikincisinin yerine geçmez. **İlk günün asıl başarı ölçüsü budur.**

### 7.4 Yedek plan

- **4 Aralık 08:00 (12. saat):** Doğrudan teklif ve takas hâlâ çalışmıyorsa yedek ağ veya rotaya geçme kararı verilir. Kararı Uniswap entegrasyonundan sorumlu kişi ekiple birlikte verir.
- Yedek sırası: (1) likiditesi doğrulanmış başka bir test ağı veya rota, (2) ekibin test tokenlarıyla kendi oluşturduğu havuz, (3) teknik engelin açıkça raporlanması. Sahte (mock) takas gerçek takas gibi gösterilmez.
- **İlk rota çalışırsa ikinci router'a zaman ayrılmaz;** doğrudan TradeVault üzerinden gerçek takasa geçilir.

---

## 8. Proje kapsamı

### MVP'de mutlaka olacaklar

- Tek işlem yönü: **USDC → WETH (ETH alımı)**.
- Kullanıcının işlem tutarı, maksimum alış fiyatı, risk tercihi ve maksimum kayma koşullarını girmesi.
- Tek gerçek piyasa veri kaynağı ve Uniswap test ağı teklifi, arayüzde ayrı etiketlerle.
- Üç ajan: Market, Risk ve Cost.
- Deterministik oylama, Risk/Cost zorunlu `YES` kuralı ve `NO_TRADE` kararı.
- Şablon gerekçeler. LLM açıklaması varsa üzerine eklenir.
- Ajanların ölçüm ve gerekçelerini gösteren basit web arayüzü.
- Cüzdan bağlantısı, gerektiğinde işlem tutarı kadar USDC izni, izin sonrası yeniden kontrol ve manuel takas onayı.
- TradeVault üzerinden Uniswap test ağında gerçek USDC → WETH takası.
- Tek sonuç ekranı: kullanıcı koşulları, ajan oyları, nihai karar, işlem sonucu ve işlem bağlantısı.

### Vakit kalırsa yapılacaklar

- LLM ile zenginleştirilmiş açıklama metinleri.
- **Otonom işlem modu:** Yalnızca manuel uçtan uca akış tamamlandıktan ve kritik kontroller çalıştıktan sonra değerlendirilir.
- Ayrıntılı işlem geçmişi ve ek analiz görünümleri.

### Kesme noktası

> **Geliştirmenin 48. saatinde (5 Aralık 20:00) manuel uçtan uca akış çalışmıyorsa, "vakit kalırsa" listesindeki tüm işler iptal edilir.** Ekip yalnızca ana akışı tamamlamaya odaklanır. Çalışmayan özellik demoda çalışıyormuş gibi gösterilmez.

### Yapılmayacaklar

- Gerçek para veya mainnet işlemleri.
- Kalıcı USDC depozitosu, kullanıcı bakiyesi, `deposit()` / `withdraw()` modeli.
- ETH satışı (`WETH → USDC`), ikinci parite veya başka tokenlar.
- Harici oracle veya birden fazla piyasa veri kaynağı. (Güncelleme, 5 Ara 2026: Cost ajanı artık teklifi aynı Uniswap havuzunun kendi 30 dakikalık ortalamasıyla (TWAP) karşılaştırıyor; karar ekip liderinin, ayrıntı ARCHITECTURE.md 7.4. Harici oracle hâlâ kapsam dışı.)
- Birden fazla blockchain desteği.
- İki router'ın paralel geliştirilmesi.
- Genel ajan hizmet pazaryeri, kapalı zarf açık artırma veya gelişmiş portföy/strateji pazarı.
- Manuel işlem akışı tamamlanmadan otonom işlem yetkisi.

---

## 9. Demoda kanıtlanacaklar

Demo videosu **2–4 dakika** olur ve hızlandırılmaz. Üç ayrı sahne gösterilir:

1. **Başarılı takas:** Üç ajan farklı verilerle analiz yapar, Risk ve Cost onaylar, kullanıcı imzalar ve TradeVault üzerinden gerçek test ağı takası yapılır. İşlem bağlantısı gösterilir.
2. **Cost vetosu:** Diğer iki ajan olumlu olsa bile Cost ajanı veto eder ve **hiç işlem gönderilmez.**
3. **Kontrat koruması:** Minimum çıktı karşılanmadığında TradeVault takası reddeder. Bu sahne test veya simülasyonla gösterilirse videoda açıkça öyle etiketlenir.

Bunlara ek olarak:
- Dört katman ayrı ayrı gösterilir: Market zamanlama sinyali, Risk ve Cost güvenlik kontrolleri, TradeVault zincir üstü sınırı.
- Arayüzde "Piyasa fiyatı" ve "Teklif edilen alış fiyatı" ayrı ayrı görünür ("Test ağı havuz fiyatı" opsiyoneldir).
- Demo için özel girdi kullanılan sahneler açıkça belirtilir.

### Jürinin sorabileceği zor sorular

| Soru | Cevabımız |
|---|---|
| "Market oyu sonucu değiştirmiyorsa neden var?" | Market bir zamanlama sinyalidir. Olumsuzsa kullanıcı açık bir uyarıyı onaylamadan işlem yapamaz. Otonom modda ise Market `YES` de zorunludur. Güvenlik (Risk, Cost, TradeVault) ile zamanlama tavsiyesini bilerek ayırdık. |
| "Kullanıcı yanlış parametreleri imzalarsa ne korunur?" | TradeVault yalnızca imzalanan sınırları uygular; yanlış imzayı bilemez. Bu yüzden onay özeti imzalanan işlemle birebir aynıdır ve test edilir. Backend imzadan sonra hiçbir değeri değiştiremez; kontrat minimum çıktıyı kendisi hesaplar ve gerçek çıktıya uygular. |
| "Gerçek piyasa sinyaliyle test ağı takasını neden birlikte gösteriyorsunuz?" | Gerçek veri, piyasanın alım için uygun olup olmadığını değerlendirmek içindir; takas ise test ağında güvenle kanıtlanır. Arayüzde "Piyasa fiyatı" ve "Teklif edilen alış fiyatı" ayrı etiketlenir. Mainnet'te bile piyasa sağlayıcısının referans fiyatı ile bir Uniswap havuzunun belirli tutar için verdiği teklif farklı olabilir; bu yüzden her katman kendi verisine bakar: Market ve Risk gerçek piyasa verisini, Cost Uniswap teklifini, TradeVault ise gerçekleşen WETH çıktısını değerlendirir. |

---

## 10. Kodlamaya başlamadan önce açık kalan kararlar

1. **Test ağı:** Uniswap üzerinde doğrulanmış token adresleri, likit USDC/WETH havuzu ve test varlığı kaynağı bulunan ağ, hazırlık ve deneme sonrasında seçilecektir.
2. **Router:** 3 Aralık 17:00'deki Uniswap oturumundan sonra ve test ağında kanıt alındıktan sonra seçilecektir. SwapRouter02 yeterliyse o tercih edilecek, aksi durumda Universal Router + Permit2 kullanılacaktır.
3. **Gerçek piyasa veri sağlayıcısı:** Ana mimaride tek bir sağlayıcı seçilecektir.
4. **Ödül şartları:** Seçilen Uniswap ödülünün güncel uygunluk şartları teslimden önce etkinlik sayfasından tekrar kontrol edilecektir.

Bu kararlar netleşene kadar proje kapsamı **USDC → WETH manuel test ağı takası** olarak sabittir. Router, test ağı veya veri sağlayıcısı seçimi ürün fikrini değiştirmez.
