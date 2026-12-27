import type { Currency, Quote } from '@/types/trade';

export const DEFAULT_RATES_TO_USD: Record<Currency, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  TRY: 36.5,
};

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createDemoQuote(): Quote {
  return {
    id: 'demo-ambarli-hamburg-2026',
    name: 'Ambarlı → Hamburg Makine & Tekstil İhracatı (Demo)',
    createdAt: '2026-03-15T09:00:00.000Z',
    updatedAt: '2026-03-15T09:00:00.000Z',
    products: [
      {
        id: 'sku-valve-body',
        name: 'CNC Paslanmaz Vana Gövdesi',
        hsCode: '8481.80.99.00.00',
        quantity: 400,
        unit: 'pcs',
        unitCost: { amount: 1280, currency: 'TRY' },
        unitNetWeightKg: 1.8,
        unitGrossWeightKg: 2.05,
        totalCbm: 3.2,
        packageCount: 4,
        packageType: 'crate',
        packageDimensionsCm: '120x80x85',
        shippingMarks: 'AHS-HAM #1-4',
      },
      {
        id: 'sku-conveyor-felt',
        name: 'Endüstriyel Konveyör Keçesi Seti',
        hsCode: '5911.90.90.00.00',
        quantity: 150,
        unit: 'set',
        unitCost: { amount: 28.5, currency: 'EUR' },
        unitNetWeightKg: 3.2,
        unitGrossWeightKg: 3.6,
        totalCbm: 4.8,
        packageCount: 6,
        packageType: 'pallet',
        packageDimensionsCm: '120x100x80',
        shippingMarks: 'AHS-HAM #5-10',
      },
      {
        id: 'sku-hydraulic-fitting',
        name: 'Yüksek Basınçlı Hidrolik Bağlantı Rekoru',
        hsCode: '7307.29.10.00.00',
        quantity: 600,
        unit: 'pcs',
        unitCost: { amount: 9.4, currency: 'USD' },
        unitNetWeightKg: 0.65,
        unitGrossWeightKg: 0.78,
        totalCbm: 1.9,
        packageCount: 15,
        packageType: 'carton',
        packageDimensionsCm: '60x40x52',
        shippingMarks: 'AHS-HAM #11-25',
      },
    ],
    logistics: {
      exportPackaging: { amount: 24500, currency: 'TRY' },
      inlandFreightOrigin: { amount: 18000, currency: 'TRY' },
      exportCustoms: { amount: 9500, currency: 'TRY' },
      originTHC: { amount: 380, currency: 'USD' },
      transportMode: 'sea',
      mainFreight: { amount: 1850, currency: 'EUR' },
      insuranceRatePct: 0.3,
      destTHC: { amount: 420, currency: 'EUR' },
      demurrageBuffer: { amount: 200, currency: 'EUR' },
      importCustoms: { amount: 180, currency: 'EUR' },
      inlandFreightDest: { amount: 540, currency: 'EUR' },
      customsDutyPct: 12,
      importVatPct: 19,
    },
    currency: {
      quoteCurrency: 'EUR',
      ratesToUsd: { ...DEFAULT_RATES_TO_USD },
      fxRiskBufferPct: 2,
    },
    profitMode: 'margin',
    profitRatePct: 18,
    exporter: {
      companyName: 'Anadolu Hassas Makine & Tekstil A.Ş.',
      address: 'İkitelli OSB Metal İşleri Sanayi Sitesi 14. Blok No: 28',
      city: 'İstanbul',
      country: 'Türkiye',
      taxId: 'TR-0680945123',
      contactName: 'Mehmet Kaya',
      email: 'export@anadoluhassas.example',
      phone: '+90 212 555 0142',
      bankName: 'Türkiye İş Bankası A.Ş.',
      iban: 'TR33 0006 4000 0021 2345 6789 01',
      swiftBic: 'ISBKTRISXXX',
      accountHolder: 'Anadolu Hassas Makine & Tekstil A.Ş.',
    },
    consignee: {
      companyName: 'RheinTech Industrie GmbH',
      address: 'Harburger Schlossstrasse 42',
      city: 'Hamburg',
      country: 'Germany',
      taxId: 'DE298451726',
      contactName: 'Lukas Weber',
      email: 'procurement@rheintech.example',
      phone: '+49 40 555 0198',
    },
    terms: {
      proformaNo: 'PI-2026-0142',
      issueDate: '2026-03-15',
      validityDate: '2026-04-14',
      portOfLoading: 'Istanbul Ambarli Port, TR',
      portOfDischarge: 'Hamburg Port, DE',
      countryOfOrigin: 'Turkey (TR)',
      paymentTerms: '30% Advance T/T, 70% Against Copy of B/L',
      leadTime: '21 Days after Deposit',
      notes:
        'Packed in ISPM-15 heat-treated export crates. Prices calculated per Incoterms 2020.',
      invoiceNo: 'CI-2026-0142',
      packingListNo: 'PL-2026-0142',
      originDeclaration:
        'We hereby certify that the goods described in this Commercial Invoice are manufactured in Turkey (TR) and qualify for A.TR movement certificate.',
      paymentDeclaration:
        'Payment terms: 30% Advance T/T, 70% Against Copy of B/L. Title to goods remains with the Seller until full payment is received.',
    },
  };
}

export function createEmptyQuote(): Quote {
  const now = new Date();
  const isoNow = now.toISOString();
  const issueDate = isoNow.slice(0, 10);
  const validity = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  return {
    id: generateId('quote'),
    name: 'Yeni İhracat Teklifi',
    createdAt: isoNow,
    updatedAt: isoNow,
    products: [
      {
        id: generateId('sku'),
        name: '',
        hsCode: '',
        quantity: 1,
        unit: 'pcs',
        unitCost: { amount: 0, currency: 'EUR' },
        unitNetWeightKg: 0,
        unitGrossWeightKg: 0,
        totalCbm: 0,
        packageType: 'carton',
      },
    ],
    logistics: {
      exportPackaging: { amount: 0, currency: 'EUR' },
      inlandFreightOrigin: { amount: 0, currency: 'EUR' },
      exportCustoms: { amount: 0, currency: 'EUR' },
      originTHC: { amount: 0, currency: 'EUR' },
      transportMode: 'sea',
      mainFreight: { amount: 0, currency: 'EUR' },
      insuranceRatePct: 0.3,
      destTHC: { amount: 0, currency: 'EUR' },
      demurrageBuffer: { amount: 0, currency: 'EUR' },
      importCustoms: { amount: 0, currency: 'EUR' },
      inlandFreightDest: { amount: 0, currency: 'EUR' },
      customsDutyPct: 0,
      importVatPct: 0,
    },
    currency: {
      quoteCurrency: 'EUR',
      ratesToUsd: { ...DEFAULT_RATES_TO_USD },
      fxRiskBufferPct: 2,
    },
    profitMode: 'margin',
    profitRatePct: 15,
    exporter: {
      companyName: '',
      address: '',
      city: '',
      country: '',
      taxId: '',
      contactName: '',
      email: '',
      phone: '',
      bankName: '',
      iban: '',
      swiftBic: '',
      accountHolder: '',
    },
    consignee: {
      companyName: '',
      address: '',
      city: '',
      country: '',
      taxId: '',
      contactName: '',
      email: '',
      phone: '',
    },
    terms: {
      proformaNo: `PI-${now.getUTCFullYear()}-0001`,
      issueDate,
      validityDate: validity,
      portOfLoading: '',
      portOfDischarge: '',
      countryOfOrigin: '',
      paymentTerms: '30% Advance T/T, 70% Against Copy of B/L',
      leadTime: '',
      notes: '',
    },
  };
}
