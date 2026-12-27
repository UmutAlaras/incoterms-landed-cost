export type Currency = 'TRY' | 'USD' | 'EUR' | 'GBP';

export type Incoterm = 'EXW' | 'FOB' | 'CIF' | 'DDP';

export type ProfitMode = 'margin' | 'markup';

export type TransportMode = 'sea' | 'air' | 'road';

export type ProductUnit = 'pcs' | 'kg' | 'set' | 'box' | 'meter' | 'pallet';

export type TradeDocumentType =
  | 'proforma'
  | 'commercial-invoice'
  | 'packing-list';

export type PdfLanguage = 'en' | 'de' | 'fr' | 'ar';

export type PackageType =
  | 'carton'
  | 'pallet'
  | 'crate'
  | 'drum'
  | 'bag'
  | 'roll';

export interface MoneyAmount {
  amount: number;
  currency: Currency;
}

export interface ProductLineItem {
  id: string;
  name: string;
  hsCode: string;
  quantity: number;
  unit: ProductUnit;
  unitCost: MoneyAmount;
  unitNetWeightKg: number;
  unitGrossWeightKg: number;
  totalCbm: number;
  packageCount?: number;
  packageType?: PackageType;
  packageDimensionsCm?: string;
  shippingMarks?: string;
}

export interface LogisticsCosts {
  exportPackaging: MoneyAmount;
  inlandFreightOrigin: MoneyAmount;
  exportCustoms: MoneyAmount;
  originTHC: MoneyAmount;
  transportMode: TransportMode;
  mainFreight: MoneyAmount;
  insuranceRatePct: number;
  destTHC: MoneyAmount;
  demurrageBuffer: MoneyAmount;
  importCustoms: MoneyAmount;
  inlandFreightDest: MoneyAmount;
  customsDutyPct: number;
  importVatPct: number;
}

export type FxRateSource = 'manual' | 'tcmb' | 'frankfurter';

export type FxRateType = 'selling' | 'buying';

export interface LiveFxRatesSnapshot {
  ratesToUsd: Record<Currency, number>;
  source: Exclude<FxRateSource, 'manual'>;
  rateType: FxRateType;
  effectiveDate: string;
  fetchedAt: string;
  bulletinNo?: string;
}

export interface CurrencySettings {
  quoteCurrency: Currency;
  /** Exchange rate relative to 1 USD (1 USD = ratesToUsd[currency]). */
  ratesToUsd: Record<Currency, number>;
  fxRiskBufferPct: number;
  rateSource?: FxRateSource;
  rateType?: FxRateType;
  ratesFetchedAt?: string;
  ratesEffectiveDate?: string;
}

export interface ExporterProfile {
  companyName: string;
  address: string;
  city: string;
  country: string;
  taxId: string;
  contactName: string;
  email: string;
  phone: string;
  logoDataUrl?: string;
  bankName: string;
  iban: string;
  swiftBic: string;
  accountHolder: string;
}

export interface ConsigneeProfile {
  companyName: string;
  address: string;
  city: string;
  country: string;
  taxId: string;
  contactName: string;
  email: string;
  phone: string;
}

export interface CommercialTerms {
  proformaNo: string;
  issueDate: string;
  validityDate: string;
  portOfLoading: string;
  portOfDischarge: string;
  countryOfOrigin: string;
  paymentTerms: string;
  leadTime: string;
  notes?: string;
  invoiceNo?: string;
  invoiceDate?: string;
  packingListNo?: string;
  originDeclaration?: string;
  paymentDeclaration?: string;
}

export interface Quote {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  parentQuoteId?: string;
  revisionNumber?: number;
  changeNote?: string;
  products: ProductLineItem[];
  logistics: LogisticsCosts;
  currency: CurrencySettings;
  profitMode: ProfitMode;
  profitRatePct: number;
  exporter: ExporterProfile;
  consignee: ConsigneeProfile;
  terms: CommercialTerms;
}

export interface IncotermCostComponents {
  productBaseCost: number;
  exportPackaging: number;
  exportLogistics: number;
  mainFreight: number;
  insurance: number;
  destinationLogistics: number;
  customsDuty: number;
  importVat: number;
  netProfit: number;
}

export interface IncotermBreakdown {
  incoterm: Incoterm;
  totalCost: number;
  unitLandedCost: number;
  recommendedPrice: number;
  unitSellingPrice: number;
  netProfit: number;
  grossMarginPct: number;
  components: IncotermCostComponents;
}

export interface LineItemCalculation {
  id: string;
  name: string;
  hsCode: string;
  quantity: number;
  unit: ProductUnit;
  convertedUnitCost: number;
  convertedTotalCost: number;
  costShare: number;
  exwUnitSellingPrice: number;
  exwTotalSellingPrice: number;
  netWeightKg: number;
  grossWeightKg: number;
  totalCbm: number;
}

export interface QuoteTotals {
  totalUnits: number;
  totalNetWeightKg: number;
  totalGrossWeightKg: number;
  totalCbm: number;
  productBaseCost: number;
  exportPackagingCost: number;
  exportLogisticsCost: number;
  mainFreightCost: number;
  cfrValue: number;
  insuranceCost: number;
  cifValue: number;
  customsDutyCost: number;
  importVatCost: number;
  destinationCosts: number;
  inlandFreightOriginCost: number;
  exportCustomsCost: number;
  originThcCost: number;
  destThcCost: number;
  demurrageBufferCost: number;
  importCustomsCost: number;
  inlandFreightDestCost: number;
}

export interface QuoteCalculationResult {
  quoteCurrency: Currency;
  totals: QuoteTotals;
  incoterms: Record<Incoterm, IncotermBreakdown>;
  lineItems: LineItemCalculation[];
  warnings: string[];
}
