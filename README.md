# Incoterms® 2020 & Landed Cost Motoru + Dış Ticaret Belge Oluşturucu

Çoklu ürün (SKU) ve çoklu para birimi destekli, **EXW / FOB / CIF / DDP** teslim şekilleri için kademeli maliyet (landed cost) hesabı yapan; kuruşu kuruşuna mutabakatlı **Proforma Invoice, Commercial Invoice ve Packing List** PDF belgelerini **EN / DE / FR / AR (RTL)** dillerinde üreten modern dış ticaret web uygulaması.

---

## Projenin Amacı ve Hedef Kitlesi

**Amaç:** İhracat teklif süreçlerinde Excel tablolarından kaynaklanan kur çevirimi, sigorta ve bileşik gümrük vergisi hatalarını ortadan kaldırmak; tek bir veri girişinden dört farklı Incoterms® 2020 senaryosunu anlık karşılaştırmak ve alıcıya/gümrüğe gönderime hazır çok dilli kurumsal PDF belgeleri üretmek.

**Hedef Kitle:**
- İhracat uzmanları ve dış ticaret operasyon ekipleri
- Üretici KOBİ'ler ve yurt dışı satış yöneticileri
- Uluslararası ticaret danışmanları ve freight forwarder ekipleri

---

## Öne Çıkan Özellikler

- **Çoklu Ürün (SKU) & Çoklu Para Birimi:** `TRY`, `USD`, `EUR` ve `GBP` cinsinden ürün ve lojistik kalemleri; çapraz kur dönüşümünde opsiyonel **FX risk tamponu**.
- **TCMB / Canlı Kur Entegrasyonu (`/api/rates`):** Tek tıkla TCMB günlük alış/satış kurları çekimi, 6 saat taze / 24 saat bayat önbellek, otomatik Frankfurter (ECB) yedeği ve manuel override koruması.
- **Hassas Incoterms® 2020 Motoru:**
  - Kademeli **EXW → FOB → CFR → CIF → DDP** şelale hesabı
  - Standart **ICC `%110` CIF sigorta** formülü: `(CFR × 1.1 × r) / (1 - 1.1 × r)`
  - **DDP bileşik vergi matrahı:** Gümrük Vergisi = `CIF × gümrük%`, İthalat KDV = `(CIF + Gümrük Vergisi) × KDV%`
  - Çift kârlılık modu: **Brüt Kâr Marjı (`margin`)** ve **Maliyet Üzeri Ek (`markup`)**
- **Karşılaştırma Matrisi & Görsel Analiz:** EXW, FOB, CIF ve DDP toplam maliyet, birim maliyet, önerilen satış fiyatı, net kâr ve maliyet bileşen dağılımı grafiği.
- **Çok Dilli & Modüler PDF Motoru (`jspdf` + `jspdf-autotable`):**
  - **3 belge şablonu:** Proforma Invoice, Commercial Invoice (menşe ve ödeme beyanlı), Packing List (koli/palet kırılımı, ölçüler, net/brüt ağırlık, CBM ve HS Code özeti)
  - **4 dil desteği (`EN`, `DE`, `FR`, `AR`):** İngilizce için hızlı Helvetica/WinAnsi (`sanitizePdfText`), Almanca/Fransızca/Arapça için yalnızca talep edildiğinde yüklenen gömülü `DejaVuSans` TTF fontları ve Arapça için özel çift yönlü (RTL) satır sıralaması (`shapeAndReorderArabicLine`)
  - A4 dikey kurumsal tasarım, opsiyonel ihracatçı logosu (aspect-ratio korumalı), ISO para birimi gösterimi (`EUR 12,450.00`)
  - Ürün satır toplamları + teslim/navlun/sigorta/vergi kalemlerinin **Genel Toplamla 0,00 kuruş sapmayla** mutabakatı
  - Banka bilgileri ve imza/kaşe bloğu için akıllı sayfa sonu koruması
- **Teklif Versiyonlama & Fark Karşılaştırma (`Rev.0`, `Rev.1`, `Rev.2`):** Revizyon oluşturma, sürüm geçmişini inceleme ve iki revizyon arasındaki navlun, kur, kârlılık ve toplam teklif farklarını yan yana görme.
- **Teklif Geçmişi (`localStorage`):** Teklifleri kaydetme, kopyalama, silme, kaydedilmemiş değişiklik uyarısı ve ihracatçı profilini hatırlama.
- **Hazır Demo Senaryosu:** `Ambarlı → Hamburg Makine & Tekstil İhracatı (Demo)` senaryosuyla anında test imkânı.

---

## Teknoloji Yığını

- **Framework:** Next.js 16 (App Router), React 19, TypeScript 5 (`strict: true`)
- **Stil & İkon:** Tailwind CSS v4, `lucide-react`
- **Grafikler:** Recharts 3
- **PDF Motoru:** `jspdf` 4 + `jspdf-autotable` 5 + `DejaVuSans` Unicode TTF
- **Test:** Vitest 5

---

## Kurulum ve Çalıştırma

### Gereksinimler
- Node.js 20+ (önerilen LTS)
- npm

### Komutlar

```bash
# 1. Bağımlılıkları kurun
npm install

# 2. Geliştirme sunucusunu başlatın (http://localhost:3000)
npm run dev

# 3. Hesaplama motoru birim testlerini çalıştırın
npm test

# 4. Üretim (production) derlemesini oluşturun
npm run build
```

İsteğe bağlı kontroller:

```bash
# Tip kontrolü
npx tsc --noEmit

# ESLint kontrolü
npm run lint

# İzleme modunda testler
npm run test:watch
```

---

## Kullanım Özeti

1. **Demo Senaryosu Yükleme:** Uygulamayı açtığınızda örnek **Ambarlı → Hamburg** çoklu ürün/kur senaryosuyla hesaplamaları anında inceleyebilirsiniz.
2. **Teklif Oluşturma (Quote Builder):**
   - Ürün satırlarını (isim, GTİP/HS Code, miktar, birim, birim maliyet, paket tipi/adedi/ölçüleri, net/brüt ağırlık, CBM) girin.
   - Lojistik maliyetlerini (ihracat ambalajı, iç nakliye, gümrük, THC, ana navlun, sigorta %, varış masrafları, gümrük vergisi %, ithalat KDV %) tanımlayın.
   - Teklif para birimini, canlı TCMB alış/satış kurlarını (veya manuel kurları), FX risk tamponunu ve kârlılık modunu (`margin` / `markup`) seçin.
   - İhracatçı (Seller), Alıcı (Consignee), banka, beyan ve ticari şartlar bilgilerini (isteğe bağlı logo dâhil) doldurun.
3. **Incoterms® Karşılaştırma:** EXW, FOB, CIF ve DDP sütunlarını ve maliyet kırılım grafiğini inceleyerek hedef teslim şeklini seçin.
4. **Çok Dilli Belge İhracı (PDF):** PDF dilini (`EN`, `DE`, `FR`, `AR`) seçip **Proforma Invoice**, **Commercial Invoice** veya **Packing List** PDF indirin.
5. **Revizyon & Teklif Geçmişi:** Üst çubuktaki **Rev.X** düğmesiyle yeni revizyon oluşturup sürümler arası fark analizi yapabilir; kayıtlı teklif çekmecesinden geçmiş teklifleri yükleyebilir, kopyalayabilir veya silebilirsiniz. Tüm veriler tarayıcı `localStorage` alanında tutulur.

---

## Dokümantasyon

- [Mimari ve Matematiksel Formül Spesifikasyonu (`ARCHITECTURE.md`)](./ARCHITECTURE.md)
- [Ürün ve Mühendislik Yol Haritası (`ROADMAP.md`)](./ROADMAP.md)
