# Sistem Mimarisi (`ARCHITECTURE.md`)

Bu doküman, **Incoterms® 2020 & Landed Cost Motoru** uygulamasının klasör yapısını, veri akışını, matematiksel hesaplama kurallarını, PDF mutabakat mimarisini ve gelecekteki PostgreSQL / Supabase geçiş planını açıklar.

---

## 1. Klasör Yapısı

Proje, Next.js (App Router) ve TypeScript (`strict: true`) üzerine kurulmuş olup iş mantığı, UI bileşenlerinden tamamen ayrıştırılmıştır:

```text
incoterms-landed-cost/
├── public/                        # Statik varlıklar
│   └── fonts/                     # Gömülü Unicode PDF fontları (DejaVuSans Regular/Bold + lisans)
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   └── rates/
│   │   │       └── route.ts       # TCMB / ECB (Frankfurter) canlı kur API uç noktası
│   │   ├── globals.css            # Tailwind v4 ve global stiller
│   │   ├── layout.tsx             # Kök HTML düzeni ve font tanımları
│   │   └── page.tsx               # Ana çalışma alanı (state orkestrasyonu)
│   ├── components/                # UI bileşen katmanı
│   │   ├── Header.tsx             # Üst araç çubuğu ve aksiyonlar
│   │   ├── ConfirmDialog.tsx      # Kaydedilmemiş değişiklik onay penceresi
│   │   ├── RevisionHistoryModal.tsx # Revizyon geçmişi ve sürüm fark karşılaştırma penceresi
│   │   ├── SavedQuotesDrawer.tsx  # Kayıtlı teklif geçmişi çekmecesi
│   │   ├── QuoteForm/             # Teklif giriş sekmeleri ve sayısal girdi bileşenleri
│   │   │   ├── QuoteFormPanel.tsx
│   │   │   ├── ProductsTab.tsx
│   │   │   ├── LogisticsTab.tsx
│   │   │   ├── CurrencyProfitTab.tsx
│   │   │   ├── PartiesTab.tsx
│   │   │   ├── MoneyAmountInput.tsx
│   │   │   └── NumericInput.tsx
│   │   └── Results/               # Karşılaştırma matrisi, KPI ve grafik bileşenleri
│   │       ├── KpiSummaryBar.tsx
│   │       ├── IncotermsMatrix.tsx
│   │       └── CostWaterfallChart.tsx
│   ├── lib/                       # Çekirdek iş mantığı (UI'dan bağımsız)
│   │   ├── trade-calculator.ts    # Incoterms® 2020 hesaplama motoru
│   │   ├── quote-diff.ts          # Teklif revizyon gruplama ve fark hesaplama motoru
│   │   ├── fx-rates.ts            # TCMB XML / Frankfurter JSON ayrıştırıcı & önbellek
│   │   ├── pdf-i18n.ts            # EN/DE/FR/AR sözlükleri ve Arapça RTL bidi yardımcı katmanı
│   │   ├── pdf-generator.ts       # Belge üretim cephesi (Proforma / CI / Packing List)
│   │   ├── pdf/                   # Modüler PDF şablon katmanı
│   │   │   ├── fonts.ts           # DejaVuSans TTF lazy-loader, önbellek ve VFS kaydı
│   │   │   ├── shared.ts          # Ortak başlık, taraf kutuları, mutabakat, RTL & tablo yardımcıları
│   │   │   ├── proforma.ts        # Proforma Invoice PDF şablonu
│   │   │   ├── commercial-invoice.ts  # Commercial Invoice PDF şablonu (menşe/ödeme beyanlı)
│   │   │   └── packing-list.ts    # Packing List PDF şablonu (koli/ölçü/HS özeti)
│   │   ├── format.ts              # Sayı, para birimi, yüzde ve lokasyon biçimleyiciler
│   │   ├── storage.ts             # QuoteRepository arayüzü + localStorage adaptörü
│   │   └── demo-scenarios.ts      # Örnek demo senaryosu ve boş teklif üretici
│   ├── types/
│   │   └── trade.ts               # Tüm domain tipleri ve sözleşmeler
│   └── __tests__/
│       ├── trade-calculator.test.ts  # Vitest hesaplama motoru birim testleri
│       ├── quote-diff.test.ts        # Vitest revizyon fark analiz testleri
│       ├── pdf-generator.test.ts     # Vitest Proforma PDF çıktı & mutabakat testleri
│       ├── trade-documents.test.ts   # Vitest Commercial Invoice & Packing List testleri
│       ├── pdf-i18n.test.ts          # Vitest EN/DE/FR/AR sözlük, RTL bidi & TTF PDF testleri
│       ├── storage.test.ts           # Vitest localStorage doğrulama & kota testleri
│       └── fx-rates.test.ts          # Vitest TCMB/Frankfurter kur & API testleri
├── ARCHITECTURE.md
├── ROADMAP.md
├── README.md
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

---

## 2. Veri Akışı

Uygulama, tek kaynak gerçeklik (single source of truth) olarak `Quote` nesnesini tutar. Formdaki her değişiklikte `calculateQuote(quote)` saf fonksiyonu çalışarak `QuoteCalculationResult` üretir; sonuçlar aynı anda karşılaştırma matrisine, grafiğe ve PDF motoruna beslenir.

```mermaid
flowchart LR
    UI["UI Katmanı\n(Quote Form / Drawer / Demo)"] -->|"Quote durumu"| Calc["calculateQuote(quote)\nsrc/lib/trade-calculator.ts"]
    Calc -->|"QuoteCalculationResult"| Matrix["EXW / FOB / CIF / DDP\nKarşılaştırma Matrisi"]
    Calc -->|"QuoteCalculationResult"| Chart["Recharts Maliyet &\nKâr Dağılım Grafiği"]
    UI -->|"Quote + Seçili Incoterm"| PDF["buildProformaPdfDoc()\nsrc/lib/pdf-generator.ts"]
    Calc -->|"QuoteCalculationResult"| PDF
    PDF -->|"jsPDF.save()"| Download["Proforma_<No>_<Incoterm>.pdf"]
    UI -->|"save / duplicate / remove"| Repo["QuoteRepository\n(localStorageQuoteRepository)"]
    Repo <-->|"JSON (v1)"| LS["window.localStorage"]
```

### Temel Tasarım İlkeleri
1. **Saf Hesaplama Katmanı:** `trade-calculator.ts` hiçbir React, DOM veya ağ bağımlılığı içermez; doğrudan Vitest altında test edilir.
2. **Uyarı Tabanlı Dayanıklılık:** Geçersiz kur, negatif sayı, `NaN`, aşırı sigorta oranı (`>= %90,91`) veya `%100+` kâr marjı gibi durumlarda uygulama çökmez; değer güvenli biçimde sınırlandırılır/sıfırlanır ve `result.warnings` dizisine tekilleştirilmiş uyarı mesajı eklenir.
3. **Çift Katmanlı PDF Üretimi:** `buildProformaPdfDoc` yalnızca `jsPDF` nesnesi döndürdüğünden QA testlerinde doğrudan metin/sayfa doğrulaması yapılabilir; `generateProformaPdf` ise yalnızca dosya adını temizleyip tarayıcı indirmesini tetikler.

---

## 3. Incoterms® 2020 Matematiksel Formül Spesifikasyonu

Tüm kaynak kod karşılığı `src/lib/trade-calculator.ts` dosyasındadır. Ara adımların tamamı **tam IEEE-754 kayan nokta duyarlılığı** ile yürütülür; yuvarlama yalnızca gösterim ve PDF mutabakatında yapılır.

### 3.1. Kur Çevirimi ve FX Risk Tamponu (`convertCurrency`)
Kurlar `1 USD = ratesToUsd[currency]` tabanında tutulur:

```text
raw = amount × (ratesToUsd[quoteCurrency] / ratesToUsd[fromCurrency])
```

FX risk tamponu (`fxRiskBufferPct`) **yalnızca çapraz kur dönüşümünde** (`fromCurrency !== quoteCurrency`) uygulanır:

```text
converted = (from === quoteCurrency)
  ? raw
  : raw × (1 + fxRiskBufferPct / 100)
```

- Geçersiz (`<= 0` veya sonlu olmayan) kur varsa sonuç `0` olarak döndürülür ve `warnings` listesine uyarı eklenir.
- Negatif tutar ve negatif FX tamponu `0` olarak işlenir ve uyarı üretilir.

### 3.2. Ürün ve Lojistik Toplamları
Her `ProductLineItem` için:
- `convertedTotalCost_i = quantity_i × convertCurrency(unitCost_i)`
- `productBaseCost = Σ convertedTotalCost_i`
- `totalUnits = Σ quantity_i`
- `totalNetWeightKg = Σ (quantity_i × unitNetWeightKg_i)`
- `totalGrossWeightKg = Σ (quantity_i × unitGrossWeightKg_i)`
- `totalCbm = Σ totalCbm_i`

### 3.3. Kademeli Maliyet Şelalesi (EXW → FOB → CFR → CIF → DDP)

```text
exportLogistics   = inlandFreightOrigin + exportCustoms + originTHC
destinationCosts  = destTHC + demurrageBuffer + importCustoms + inlandFreightDest

EXW               = productBaseCost + exportPackaging
FOB               = EXW + exportLogistics
CFR               = FOB + mainFreight
```

#### ICC `%110` CIF Sigorta Formülü (`calculateCifInsurance`)
Uluslararası ticarette asgari sigorta teminatı CIF bedelinin `%110`'udur. Sigortanın kendi matrahına dâhil olduğu kendi kendini tutarlı kılan kapalı form çözüm kullanılır:

```text
Insurance = (CFR + Insurance) × 1.1 × r
⇒ Insurance = (CFR × 1.1 × r) / (1 - 1.1 × r)
```

Burada `r = insuranceRatePct / 100` şeklindedir.
- `1.1 × r >= 1` (yani `insuranceRatePct >= 90.909...%`) olduğunda payda sıfır/negatif riskine karşı oran `MAX_INSURANCE_RATE_PCT = 90` olarak kelepçelenir ve uyarı eklenir.

```text
CIF = CFR + Insurance
```

#### DDP Bileşik Vergi Matrahı
İthalat KDV'si yalnızca CIF üzerinden değil, **CIF + Gümrük Vergisi** toplam matrahı üzerinden hesaplanır:

```text
customsDuty = CIF × (customsDutyPct / 100)
importVat   = (CIF + customsDuty) × (importVatPct / 100)
DDP         = CIF + destinationCosts + customsDuty + importVat
```

### 3.4. Kârlılık Modları (`applyProfit`): Margin vs. Markup
Her bir Incoterm kademesi (`EXW`, `FOB`, `CIF`, `DDP`) için `p = profitRatePct / 100` olmak üzere:

| Mod | Satış Fiyatı (`recommendedPrice`) | Açıklama |
|---|---|---|
| `margin` (Brüt Kâr Marjı) | `totalCost / (1 - p)` | Kâr, **satış fiyatının** `%p`'sidir. `profitRatePct >= 100` ise `99.9%` değerine kelepçelenir. |
| `markup` (Maliyet Üzeri Ek) | `totalCost × (1 + p)` | Kâr, **toplam maliyetin** `%p`'sidir. |

Her iki modda da:
```text
netProfit      = recommendedPrice - totalCost
grossMarginPct = recommendedPrice > 0 ? (netProfit / recommendedPrice) × 100 : 0
unitLandedCost = totalUnits > 0 ? totalCost / totalUnits : 0
unitSelling    = totalUnits > 0 ? recommendedPrice / totalUnits : 0
```

### 3.5. Ürün Bazında EXW Dağılımı
Her ürün satırının ana ürün maliyetindeki payı:
```text
costShare_i            = productBaseCost > 0 ? convertedTotalCost_i / productBaseCost : 0
exwTotalSellingPrice_i = incoterms.EXW.recommendedPrice × costShare_i
exwUnitSellingPrice_i  = quantity_i > 0 ? exwTotalSellingPrice_i / quantity_i : 0
```

### 3.6. Yuvarlama ve PDF Kuruş Mutabakat Kuralı
`roundCurrency(value, decimals = 2)` fonksiyonu, IEEE-754 kaymasını (`1.005 → 1.00` gibi) önlemek için ölçekli `Number.EPSILON` sapması uygular:

```ts
scaled = Math.abs(value) * 10 ** decimals;
rounded = sign * (Math.round(scaled + Number.EPSILON * Math.max(1, scaled)) / 10 ** decimals);
```

PDF motoru (`src/lib/pdf-generator.ts`), seçilen Incoterm için ticari satış çarpanını hesaplar:

```text
k = totalCost > 0 ? recommendedPrice / totalCost : 1
```
- `margin` için `k = 1 / (1 - p)`
- `markup` için `k = 1 + p`

Ardından tüm maliyet bileşenleri `k` ile çarpılarak ticari satış esasına çevrilir:
1. `grandTotal = roundCurrency(breakdown.recommendedPrice)`
2. `exwSubtotal = roundCurrency((productBaseCost + exportPackaging) × k)`
3. Ürün tablosu satırları `costShare` oranında `exwSubtotal` değerine dağıtılır; oluşan `±0,01` yuvarlama farkı **sıfır olmayan son satıra** eklenir.
4. Seçili Incoterm'e göre ek ticari teslim kalemleri (`exportLogistics`, `mainFreight`, `insurance`, `destinationLogistics`, `customsDuty`, `importVat`) `k` ile çarpılıp yuvarlanır; `grandTotal - exwSubtotal - sum(charges)` artık farkı **sıfır olmayan son masraf satırına** yansıtılır.
5. **Mutabakat garantisi:**
   - `sum(PDF ürün satır tutarları) === exwSubtotal`
   - `exwSubtotal + sum(PDF masraf satırları) === grandTotal`
   - `grandTotal === roundCurrency(result.incoterms[incoterm].recommendedPrice)`
6. **Birim fiyat hassasiyeti:** Satır bazında 2 ondalığa yuvarlanmış birim fiyat × miktar ile yuvarlanmış satır toplamı arasında `>= 0.005` fark oluşuyorsa, PDF tablosundaki `Unit Price` sütunu otomatik olarak **4 ondalık** hassasiyetle basılır; diğer durumlarda 2 ondalık korunur. (Tüm toplam/ara toplam satırları her zaman 2 ondalıktır.)

*(Özel uç durum: Ürün ana maliyeti `0` olup ihracat ambalajı `> 0` ise `Export Packaging` ayrı bir masraf satırı olarak listelenir.)*

### 3.7. PDF Metin Sanitizasyonu (`sanitizePdfText`)
Standart `jsPDF` Helvetica fontu WinAnsi (`cp1252`) karakter setini kullanır. `sanitizePdfText`:
- Metni `NFC` biçimine normalleştirir (ayrık aksan işaretlerini birleştirir).
- WinAnsi'de sorun çıkaran Türkçe harfleri (`ğ→g`, `Ğ→G`, `ş→s`, `Ş→S`, `ı→i`, `İ→I`), para sembollerini (`₺→TRY`, `€→EUR`, `£→GBP`), okları/işaretleri (`→→->`, `←→<-`, `↔→<->`, `≥→>=`, `≤→<=`) ve akıllı tırnak/tireleri ASCII karşılıklarına dönüştürür.
- `\x20-\x7E`, `\xA0-\xFF` ve satır sonu (`\n`) dışındaki karakterleri temizler.
- `®` (`\xAE`) WinAnsi tarafından desteklendiği için korunur (`Incoterms® 2020`).

### 3.8. Çok Dilli PDF (`EN / DE / FR / AR`), Gömülü Unicode Font ve Arapça RTL
- **İngilizce (`en`):** Varsayılan olarak standart `helvetica` + `sanitizePdfText` yolunu korur; böylece ilk sayfa yüklemesine sıfır ek font maliyeti biner ve mevcut ASCII PDF metin testleri birebir geçerli kalır.
- **Almanca / Fransızca / Arapça (`de`, `fr`, `ar`):** Yalnızca kullanıcı bu dillerden birini dışa aktardığında `src/lib/pdf/fonts.ts` içindeki `loadUnicodePdfFonts()` fonksiyonu `public/fonts/DejaVuSans.ttf` ve `public/fonts/DejaVuSans-Bold.ttf` dosyalarını dinamik olarak indirip bellek içinde önbellekler ve `jsPDF` VFS'sine kaydeder.
- **Stil Koruması:** Yalnızca `normal` ve `bold` TTF yüzleri kayıtlı olduğundan `setPdfFont()` yardımcısı `DejaVuSans` aktifken `italic` isteklerini güvenli biçimde `normal` stiline eşler.
- **Arapça RTL & Bidi Sıralaması (`shapeAndReorderArabicLine`):** `jsPDF`'nin global `setR2L(true)` bayrağı sayıları ve ISO para birimlerini ters çevirdiği (`EUR 12,450.00` → `00.054,21 RUE`) için **kesinlikle kullanılmaz**. Bunun yerine `src/lib/pdf-i18n.ts`:
  1. `doc.processArabic(line)` ile Arapça harfleri Presentation Forms-B gliflerine dönüştürür.
  2. Satırı `rtl` / `ltr` / `neutral` segmentlere ayırır; tarih, yüzde (`110%`), `Incoterms® 2020` ve ISO para birimlerini LTR bütünlüğünde birleştirir.
  3. Yalnızca RTL segmentlerin karakter sırasını ters çevirip parantezleri aynalar ve segment dizisini sağdan sola görsel sıraya koyar.
- **Layout Aynalaması:** `src/lib/pdf/shared.ts` ve belge şablonları (`proforma`, `commercial-invoice`, `packing-list`), `ctx.isRtl` bayrağına göre başlık/logo hizasını, meta kutularını, taraf kartlarını, özet panellerini ve `jspdf-autotable` sütun sırasını aynalar.

---

## 4. `localStorage` → PostgreSQL / Supabase Geçiş Notları

Mevcut uygulamada veri erişimi `src/lib/storage.ts` içindeki `QuoteRepository` arayüzüyle soyutlanmıştır. Anahtar isimleri:
- `incoterms_saved_quotes_v1` — Kayıtlı teklif dizisi (`Quote[]`)
- `incoterms_exporter_profile_v1` — Varsayılan ihracatçı profili (`ExporterProfile`)
- `incoterms_last_live_rates_v1` — Son başarılı canlı kur anlık görüntüsü (`LiveFxRatesSnapshot`)

### 4.1. Önerilen PostgreSQL / Supabase Şeması

```sql
create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table exporter_profiles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  company_name text not null,
  address text default '',
  city text default '',
  country text default '',
  tax_id text default '',
  contact_name text default '',
  email text default '',
  phone text default '',
  logo_url text,                      -- Supabase Storage yolu/URL'si
  bank_name text default '',
  account_holder text default '',
  iban text default '',
  swift_bic text default '',
  updated_at timestamptz not null default now()
);

create table quotes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  created_by uuid references auth.users(id),
  parent_quote_id uuid references quotes(id) on delete set null,
  revision_number integer not null default 0,
  name text not null,
  proforma_no text not null,
  quote_currency text not null check (quote_currency in ('TRY','USD','EUR','GBP')),
  profit_mode text not null check (profit_mode in ('margin','markup')),
  profit_rate_pct numeric(8,4) not null default 0,
  selected_incoterm text check (selected_incoterm in ('EXW','FOB','CIF','DDP')),
  payload jsonb not null,             -- Tam Quote nesnesi (products, logistics, currency, parties, terms)
  calculated_summary jsonb,           -- Raporlama/arama için anlık EXW/FOB/CIF/DDP toplamları
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_quotes_org_updated on quotes (organization_id, updated_at desc);
create index idx_quotes_proforma_no on quotes (organization_id, proforma_no);
```

> **Not:** İleride müşteri bazlı analitik ve SQL filtreleme gerektiğinde `products` ve `consignees` ayrı normalize tablolara çıkarılabilir; `payload jsonb` sütunu şema evrimi sırasında geriye dönük uyumluluğu kolaylaştırır.

### 4.2. `QuoteRepository` Adaptör Stratejisi
- `localStorageQuoteRepository` yerine Faz 3'te `supabaseQuoteRepository` eklenecektir.
- Sunucu çağrıları asenkron olacağı için arayüzün metot imzaları `Promise<...>` döndürecek şekilde (`AsyncQuoteRepository`) genişletilebilir veya React tarafında ince bir async wrapper/hook (`useQuotes`) kullanılabilir.
- `trade-calculator.ts` ve `pdf-generator.ts` hiçbir değişiklik gerektirmeden aynı `Quote` nesnesiyle çalışmaya devam eder.

### 4.3. RLS (Row-Level Security) ve Storage Notları
- Her tabloda `alter table ... enable row level security;` etkinleştirilmeli ve yalnızca kullanıcının üyesi olduğu `organization_id` satırlarına okuma/yazma izni verilmelidir.
- İhracatçı logoları `localStorage` içindeki `base64` data URL'leri yerine `exporter-logos/{organization_id}/{uuid}.png` yoluyla **Supabase Storage** üzerinde saklanmalı; PDF oluşturulurken imzalı URL veya güvenli fetch ile data URL'ye dönüştürülmelidir.
- Şifreli/süreli canlı teklif paylaşımı için ayrı bir `quote_share_links` tablosunda `token_hash`, `expires_at`, `password_hash` ve `revoked_at` tutulmalıdır.
