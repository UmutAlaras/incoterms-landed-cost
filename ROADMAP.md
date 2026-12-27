# Ürün ve Mühendislik Yol Haritası (`ROADMAP.md`)

Bu doküman, **Incoterms® 2020 & Landed Cost Motoru + İngilizce Proforma Invoice Oluşturucu** uygulamasının mevcut MVP durumunu ve B2B SaaS olgunluğuna uzanan dört fazlı geliştirme planını tanımlar.

---

## Faz 1 — MVP (Çekirdek Motor, Karşılaştırma ve PDF Çıktısı)

**Hedef:** İhracatçıların çoklu ürün ve çoklu para birimiyle Incoterms® 2020 maliyet hesabını hatasız yapabilmesi, EXW/FOB/CIF/DDP tekliflerini yan yana karşılaştırması ve kurumsal İngilizce Proforma Invoice PDF indirebilmesi.

### Kontrol Listesi
- [x] Çoklu SKU (`ProductLineItem`), ağırlık (net/brüt kg) ve hacim (CBM) veri modeli (`src/types/trade.ts`)
- [x] Tam duyarlıklı (full-precision IEEE-754) kur çevirimi ve çapraz kur FX risk tamponu (`src/lib/trade-calculator.ts`)
- [x] ICC `%110` CIF sigorta formülü (`Insurance = (CFR × 1.1 × r) / (1 - 1.1 × r)`) ve üst sınır koruması
- [x] DDP bileşik vergi matrahı (Gümrük Vergisi = CIF × gümrük%; İthalat KDV = (CIF + Gümrük Vergisi) × KDV%)
- [x] Çift kârlılık modu (`margin` / `markup`) ve 0 / negatif / `NaN` / `%100+` uç durum doğrulaması (`warnings`)
- [x] EXW, FOB, CIF ve DDP karşılaştırma matrisi ve bileşen dağılım grafiği (Recharts)
- [x] Kurumsal A4 İngilizce Proforma Invoice PDF motoru (`src/lib/pdf-generator.ts` — `jspdf` + `jspdf-autotable`)
- [x] WinAnsi/Helvetica uyumlu metin temizleme (`sanitizePdfText`), opsiyonel logo ekleme ve kuruşu kuruşuna mutabakat (reconciliation)
- [x] İstemci taraflı teklif geçmişi, kopyalama, silme ve ihracatçı profili kalıcılığı (`localStorageQuoteRepository` — `src/lib/storage.ts`)
- [x] Gerçekçi demo senaryosu (`Ambarlı → Hamburg Makine & Tekstil İhracatı`, `src/lib/demo-scenarios.ts`)
- [x] Hesaplama motoru birim testleri (`src/__tests__/trade-calculator.test.ts` — Vitest)
- [x] Uçtan uca canlı doğrulama: PDF çıktısının gerçek çok sayfalı SKU listesi, uzun açıklama, logo ve Türkçe karakterlerle görsel kontrolü (`npm run build` + tarayıcı smoke testi)

### Teknik Gereksinimler
- Next.js (App Router) + React 19 + TypeScript (`strict: true`) + Tailwind CSS v4.
- Tüm finansal ara adımlarda yuvarlama yapmadan tam `number` duyarlılığı; yuvarlamanın yalnızca gösterim ve PDF mutabakat katmanında `roundCurrency` ile uygulanması.
- PDF motorunun `window` bağımsız test edilebilir `buildProformaPdfDoc` fonksiyonunu ve tarayıcı indirme için `generateProformaPdf` sarmalayıcısını ayırması.
- Veri erişiminin `QuoteRepository` arayüzü üzerinden soyutlanması (Faz 3'te veritabanına sorunsuz geçiş için).

### Kabul Kriterleri
- Tüm `vitest run` birim testleri sıfır hata ile geçer; `npx tsc --noEmit` ve `npm run build` temiz tamamlanır.
- PDF üzerindeki `sum(ürün satır tutarları) === Goods Subtotal (EXW basis)` ve `Goods Subtotal + teslim/lojistik/vergi kalemleri === Grand Total` eşitliği **0,00** kuruş sapmayla sağlanır.
- Hiçbir senaryoda (boş ürün listesi, `0` birim fiyat, `0` kur koruması, çok yüksek marj) UI veya PDF tarafında `NaN`, `Infinity` veya bozuk Türkçe/para birimi glifi (`ğ`, `ş`, `ı`, `İ`, `₺`, `→`) oluşmaz.
- Banka bilgileri ve imza/kaşe bloğu sayfa sonunda bölünmez.

### Olası Riskler ve Azaltma Stratejileri
| Risk | Etki | Azaltma Stratejisi |
|---|---|---|
| Standart jsPDF Helvetica fontunda Türkçe/Unicode karakterlerin bozulması | Müşteriye giden belgede profesyonellik kaybı | `sanitizePdfText` ile NFC normalizasyonu, WinAnsi dışı karakterlerin transliterasyonu (`ğ→g`, `₺→TRY`, `€→EUR`) ve `®` korunması |
| Ara yuvarlamadan doğan 0,01 birimlik mutabakat farkı | Alıcı/denetçi nezdinde güven kaybı | Hesap motorunda tam hassasiyet; PDF satırlarında ve masraf kalemlerinde artık kuruşun son sıfır olmayan satıra yansıtılması |
| `localStorage` kota aşımı (büyük base64 logolar nedeniyle) | Kayıt işleminin sessizce başarısız olması | `writeJson` içinde `try/catch` koruması; kullanıcı arayüzünde küçük/optimize logo boyutu önerisi; Faz 3'te Supabase Storage'a geçiş |

---

## Faz 2 — Dış Ticaret Operasyon Genişlemesi

**Hedef:** Teklif aşamasından sevkiyat ve faturalandırma belgelerine geçişi hızlandırmak, kur güncelliğini otomatikleştirmek ve çok dilli ihracat operasyonlarını desteklemek.

### Kontrol Listesi
- [x] **Packing List (Çeki Listesi)** PDF şablonu (koli/palet kırılımı, net/brüt ağırlık, CBM, HS Code özeti)
- [x] **Commercial Invoice (Ticari Fatura)** PDF şablonu (Proforma'dan tek tıkla dönüşüm, menşe ve ödeme beyanı alanları)
- [x] **TCMB / canlı kur API entegrasyonu** (Next.js Route Handler + önbellekleme + manuel override desteği)
- [x] **Teklif versiyonlama (`Rev.0`, `Rev.1`, `Rev.2`)** ve versiyonlar arası fiyat/maliyet fark karşılaştırması
- [x] **Çoklu dil PDF desteği** (`EN`, `DE`, `FR`, `AR` — Arapça için RTL ve Unicode gömülü font desteği)

### Teknik Gereksinimler
- TCMB XML (`today.xml`) veya yedek kur sağlayıcısı (ECB / Frankfurter) için sunucu taraflı `/api/rates` uç noktası ve `Cache-Control` / stale-while-revalidate stratejisi.
- PDF şablon motorunun ortak başlık, taraf kutuları ve mutabakat yardımcıları üzerinden modülerleştirilmesi (`proforma`, `commercial-invoice`, `packing-list`).
- Çok dilli PDF için sözlük tabanlı çeviri katmanı (`src/lib/pdf-i18n.ts`) ve özellikle Arapça/özel karakterler için gömülü TTF font (`DejaVuSans` Regular/Bold) desteği.
- Versiyonlama için `Quote` şemasına `parentQuoteId`, `revisionNumber` ve `changeNote` alanlarının eklenmesi.

### Kabul Kriterleri
- Tek tıkla TCMB alış/satış kurları çekilir, çekim tarihi/saati saklanır; API erişilemezse son geçerli kur veya kullanıcı girişiyle kesintisiz devam edilir.
- Bir Proforma'dan oluşturulan Commercial Invoice ve Packing List, ürün miktarları, HS kodları, ağırlık/CBM toplamları ve genel toplamı birebir taşır.
- Revizyon geçmişi açıldığında iki sürüm arasındaki navlun, kur, kârlılık ve toplam teklif farkı net olarak görüntülenir.
- `EN/DE/FR/AR` çıktılarında metin taşması veya karakter bozulması yaşanmaz.

### Olası Riskler ve Azaltma Stratejileri
| Risk | Etki | Azaltma Stratejisi |
|---|---|---|
| Dış kur API kesintileri veya CORS/rate-limit hataları | Güncel kur çekilememesi | Sunucu taraflı proxy, 6–12 saatlik önbellek, ikincil sağlayıcı fallback ve manuel düzenleme imkânı |
| PDF'e TTF font gömmesinin dosya boyutunu büyütmesi | İstemci indirme hızının düşmesi | Fontların yalnızca ilgili dil seçildiğinde dinamik `import()` ile yüklenmesi ve subset edilmiş TTF kullanılması |
| Ticari belgede yasal zorunlu alanların eksik kalması | Gümrük süreçlerinde gecikme | Ülke/ihracatçı kontrol listesi uyarıları ve dış ticaret müşaviri gözden geçirmesinden geçmiş şablonlar |

---

## Faz 3 — B2B SaaS Altyapısı

**Hedef:** Tek kullanıcılı tarayıcı aracını çok kullanıcılı, güvenli, bulut tabanlı ve müşteriyle etkileşimli bir B2B teklif platformuna dönüştürmek.

### Kontrol Listesi
- [ ] **Kimlik doğrulama (Auth):** E-posta/şifre ve Magic Link (Supabase Auth veya eşdeğeri), organizasyon/firma üyeliği
- [ ] **Veritabanı geçişi:** `QuoteRepository` arayüzü arkasında PostgreSQL / Supabase adaptörü ve veri göç (import) aracı
- [ ] **Müşteri (Consignee) CRM rehberi:** Kayıtlı alıcı profilleri, teklif geçmişi, notlar ve hızlı teklif başlatma
- [ ] **Şifreli / süreli canlı teklif linki:** Müşterinin teklifi tarayıcıda görüntüleyip onaylayabileceği veya revizyon talep edebileceği paylaşım sayfası
- [ ] **E-posta entegrasyonu:** Proforma PDF'ini ve canlı teklif bağlantısını doğrudan sistem içinden gönderme (Resend / Postmark) ve açılma kaydı

### Teknik Gereksinimler
- Multi-tenant izolasyon için PostgreSQL Row-Level Security (RLS) politikaları (`organization_id` bazlı erişim).
- Mevcut `localStorageQuoteRepository` ile uyumlu asenkron `AsyncQuoteRepository` adaptör katmanı.
- İhracatçı logolarının `base64` yerine Supabase Storage (imzalı/genel CDN URL) üzerinde saklanması.
- Paylaşılan teklif bağlantıları için kriptografik token, isteğe bağlı parola koruması (`bcrypt`/Argon2 hash) ve geçerlilik tarihi (`expires_at`) kontrolü.

### Kabul Kriterleri
- Yeni kullanıcı kayıt olup `localStorage`'daki eski tekliflerini tek tıkla buluta aktarabilir.
- Bir organizasyonun verileri başka bir organizasyon tarafından API veya sorgu düzeyinde görüntülenemez (RLS testleriyle doğrulanmış).
- Paylaşım linki süresi dolduğunda veya iptal edildiğinde erişim engellenir; müşteri PDF indirebilir ve onay/red aksiyonu bırakabilir.
- E-posta gönderim durumu (`queued`, `sent`, `delivered`, `bounced`) teklif zaman çizelgesinde izlenebilir.

### Olası Riskler ve Azaltma Stratejileri
| Risk | Etki | Azaltma Stratejisi |
|---|---|---|
| Tenant veri sızıntısı riski | Kritik güvenlik ve gizlilik ihlali | Tüm tablolarda varsayılan kapalı (deny-all) RLS politikaları ve otomatik entegrasyon testleri |
| E-postaların spam klasörüne düşmesi | Müşterinin teklifi görmemesi | SPF, DKIM ve DMARC yapılandırması, doğrulanmış gönderici alan adı ve sade HTML/metin şablon |
| `localStorage` → bulut göçünde veri kaybı veya şema uyumsuzluğu | Eski tekliflerin bozulması | JSON şema sürümleme (`v1`), Zod doğrulaması ve idempotent (tekrar çalıştırılabilir) içe aktarma |

---

## Faz 4 — İleri Analitik & Ticarileştirme

**Hedef:** Otomatik tarife/lojistik zekâsı, ekip içi yönetişim ve abonelik gelir modeliyle ölçeklenebilir ticari ürüne ulaşmak.

### Kontrol Listesi
- [ ] **GTİP / HS Code ve ülke bazlı gümrük vergisi veritabanı entegrasyonu** (MFN / tercihli tarife, EUR.1 / ATR ipuçları)
- [ ] **Konteyner hacim (`20'DC / 40'DC / 40'HC`) CBM doluluk ve yükleme uyarısı** (ağırlık limiti kontrolü dâhil)
- [ ] **Ekip içi onay akışı** (ör. marj `%12` altındaysa satış müdürü onayı zorunluluğu, yorum ve denetim kaydı)
- [ ] **Abonelik ve ödeme altyapısı** (Stripe / Iyzico — plan bazlı PDF, kullanıcı ve teklif limitleri, faturalandırma webhook'ları)

### Teknik Gereksinimler
- HS Code arama/öneri servisi için indekslenmiş PostgreSQL tam metin araması ve dış tarife API entegrasyonu (veri güncellik tarihiyle birlikte).
- Konteyner kapasite kuralları modülü (`20'DC ≈ 33 CBM / 28 t`, `40'DC ≈ 67 CBM / 26.5 t`, `40'HC ≈ 76 CBM / 26.5 t`; pratik yükleme katsayısıyla uyarı eşiği).
- Durum makinesi (state machine) tabanlı teklif onay akışı (`draft → pending_approval → approved → sent → accepted / rejected`) ve değiştirilemez `audit_logs` tablosu.
- Ödeme sağlayıcısı webhook'ları için imza doğrulaması ve idempotent abonelik senkronizasyonu.

### Kabul Kriterleri
- Hedef ülke ve geçerli HS Code girildiğinde referans gümrük vergisi ve KDV oranı kaynak bilgisiyle önerilir; kullanıcı isterse manuel güncelleyebilir.
- Toplam CBM veya brüt ağırlık seçili konteyner kapasitesinin `%90`'ını aştığında uyarı, `%100`'ünü aştığında bir üst konteyner veya çoklu konteyner önerisi gösterilir.
- Belirlenen kâr marjı eşiğinin altındaki teklifler onay olmadan müşteriye gönderilemez / PDF üzerinde "Taslak" damgasıyla işaretlenir.
- Ödeme sonrası plan hakları anlık güncellenir; iptal/yenileme başarısızlığı durumlarında veri kaybı olmadan salt-okunur geçiş yapılır.

### Olası Riskler ve Azaltma Stratejileri
| Risk | Etki | Azaltma Stratejisi |
|---|---|---|
| Gümrük vergisi verilerinin güncelliğini yitirmesi veya ülke istisnaları | Yanlış DDP maliyet hesabı ve mali zarar | Her oranın yanında kaynak ve "son güncelleme" tarihi gösterimi + "yasal bağlayıcılık taşımaz, müşavir teyidi gerektirir" uyarısı |
| Konteyner istifleme geometrisinin teorik CBM ile uyuşmaması | Yükün konteynere sığmaması | Brüt hacme ek olarak `%80–%85` pratik istifleme katsayısıyla erken uyarı ve paket ölçüsü doğrulama notu |
| Ödeme webhook gecikmeleri veya çift işleme | Abonelik senaryolarında tutarsızlık | Event ID bazlı idempotency anahtarı ve periyodik abonelik mutabakat işi (reconciliation job) |
