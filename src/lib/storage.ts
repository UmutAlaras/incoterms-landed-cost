import type {
  CommercialTerms,
  ConsigneeProfile,
  Currency,
  CurrencySettings,
  ExporterProfile,
  FxRateSource,
  FxRateType,
  LiveFxRatesSnapshot,
  LogisticsCosts,
  MoneyAmount,
  PackageType,
  ProductLineItem,
  ProductUnit,
  ProfitMode,
  Quote,
  TransportMode,
} from '@/types/trade';

export const SAVED_QUOTES_STORAGE_KEY = 'incoterms_saved_quotes_v1';
export const EXPORTER_PROFILE_STORAGE_KEY = 'incoterms_exporter_profile_v1';
export const LAST_LIVE_RATES_STORAGE_KEY = 'incoterms_last_live_rates_v1';

const VALID_CURRENCIES: ReadonlySet<string> = new Set<Currency>([
  'TRY',
  'USD',
  'EUR',
  'GBP',
]);
const VALID_PRODUCT_UNITS: ReadonlySet<string> = new Set<ProductUnit>([
  'pcs',
  'kg',
  'set',
  'box',
  'meter',
  'pallet',
]);
const VALID_PACKAGE_TYPES: ReadonlySet<string> = new Set<PackageType>([
  'carton',
  'pallet',
  'crate',
  'drum',
  'bag',
  'roll',
]);
const VALID_TRANSPORT_MODES: ReadonlySet<string> = new Set<TransportMode>([
  'sea',
  'air',
  'road',
]);
const VALID_PROFIT_MODES: ReadonlySet<string> = new Set<ProfitMode>([
  'margin',
  'markup',
]);
const VALID_FX_RATE_SOURCES: ReadonlySet<string> = new Set<FxRateSource>([
  'manual',
  'tcmb',
  'frankfurter',
]);
const VALID_FX_RATE_TYPES: ReadonlySet<string> = new Set<FxRateType>([
  'selling',
  'buying',
]);

export interface QuoteRepository {
  loadAll(): Quote[];
  save(quote: Quote): Quote[];
  saveWithStatus(quote: Quote): { quotes: Quote[]; saved: boolean };
  duplicate(id: string): {
    quotes: Quote[];
    duplicated: Quote | null;
    saved: boolean;
  };
  createRevision(
    quote: Quote,
    changeNote?: string,
  ): {
    quotes: Quote[];
    revision: Quote | null;
    saved: boolean;
  };
  remove(id: string): Quote[];
  removeWithStatus(id: string): { quotes: Quote[]; saved: boolean };
  loadExporterProfile(): ExporterProfile | null;
  saveExporterProfile(profile: ExporterProfile): boolean;
  loadLastLiveRates(): LiveFxRatesSnapshot | null;
  saveLastLiveRates(snapshot: LiveFxRatesSnapshot): boolean;
}

function isBrowser(): boolean {
  return (
    typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
  );
}

function cloneQuote(quote: Quote): Quote {
  if (typeof structuredClone === 'function') {
    return structuredClone(quote);
  }
  return JSON.parse(JSON.stringify(quote)) as Quote;
}

function generateQuoteId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `quote-${crypto.randomUUID()}`;
  }
  return `quote-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function readJson<T>(key: string): T | null {
  if (!isBrowser()) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): boolean {
  if (!isBrowser()) {
    return false;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function buildCopyProformaNo(existing: string): string {
  const base = existing.trim();
  if (!base) {
    return 'COPY';
  }
  const suffix = '-COPY';
  return base.endsWith(suffix) ? base : `${base}${suffix}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidCurrency(value: unknown): value is Currency {
  return typeof value === 'string' && VALID_CURRENCIES.has(value);
}

function isValidProductUnit(value: unknown): value is ProductUnit {
  return typeof value === 'string' && VALID_PRODUCT_UNITS.has(value);
}

function isValidPackageType(value: unknown): value is PackageType {
  return typeof value === 'string' && VALID_PACKAGE_TYPES.has(value);
}

function isValidTransportMode(value: unknown): value is TransportMode {
  return typeof value === 'string' && VALID_TRANSPORT_MODES.has(value);
}

function isValidProfitMode(value: unknown): value is ProfitMode {
  return typeof value === 'string' && VALID_PROFIT_MODES.has(value);
}

function isValidMoneyAmount(value: unknown): value is MoneyAmount {
  return (
    isRecord(value) &&
    isFiniteNumber(value.amount) &&
    isValidCurrency(value.currency)
  );
}

function isValidProductLineItem(value: unknown): value is ProductLineItem {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.hsCode === 'string' &&
    isFiniteNumber(value.quantity) &&
    isValidProductUnit(value.unit) &&
    isValidMoneyAmount(value.unitCost) &&
    isFiniteNumber(value.unitNetWeightKg) &&
    isFiniteNumber(value.unitGrossWeightKg) &&
    isFiniteNumber(value.totalCbm) &&
    (value.packageCount === undefined ||
      (isFiniteNumber(value.packageCount) && value.packageCount >= 0)) &&
    (value.packageType === undefined ||
      isValidPackageType(value.packageType)) &&
    (value.packageDimensionsCm === undefined ||
      typeof value.packageDimensionsCm === 'string') &&
    (value.shippingMarks === undefined ||
      typeof value.shippingMarks === 'string')
  );
}

function isValidLogistics(value: unknown): value is LogisticsCosts {
  if (!isRecord(value)) {
    return false;
  }
  const moneyKeys: (keyof LogisticsCosts)[] = [
    'exportPackaging',
    'inlandFreightOrigin',
    'exportCustoms',
    'originTHC',
    'mainFreight',
    'destTHC',
    'demurrageBuffer',
    'importCustoms',
    'inlandFreightDest',
  ];
  return (
    moneyKeys.every((key) => isValidMoneyAmount(value[key])) &&
    isValidTransportMode(value.transportMode) &&
    isFiniteNumber(value.insuranceRatePct) &&
    isFiniteNumber(value.customsDutyPct) &&
    isFiniteNumber(value.importVatPct)
  );
}

function isPositiveFiniteNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0;
}

function isValidFxRateSource(value: unknown): value is FxRateSource {
  return typeof value === 'string' && VALID_FX_RATE_SOURCES.has(value);
}

function isValidFxRateType(value: unknown): value is FxRateType {
  return typeof value === 'string' && VALID_FX_RATE_TYPES.has(value);
}

function isValidCurrencySettings(value: unknown): value is CurrencySettings {
  if (!isRecord(value) || !isRecord(value.ratesToUsd)) {
    return false;
  }
  const rateKeys: Currency[] = ['TRY', 'USD', 'EUR', 'GBP'];
  const ratesToUsd = value.ratesToUsd;
  return (
    isValidCurrency(value.quoteCurrency) &&
    isFiniteNumber(value.fxRiskBufferPct) &&
    rateKeys.every((key) => isFiniteNumber(ratesToUsd[key])) &&
    (value.rateSource === undefined || isValidFxRateSource(value.rateSource)) &&
    (value.rateType === undefined || isValidFxRateType(value.rateType)) &&
    (value.ratesFetchedAt === undefined ||
      typeof value.ratesFetchedAt === 'string') &&
    (value.ratesEffectiveDate === undefined ||
      typeof value.ratesEffectiveDate === 'string')
  );
}

function isValidLiveFxRatesSnapshot(
  value: unknown,
): value is LiveFxRatesSnapshot {
  if (!isRecord(value) || !isRecord(value.ratesToUsd)) {
    return false;
  }
  const rateKeys: Currency[] = ['TRY', 'USD', 'EUR', 'GBP'];
  const ratesToUsd = value.ratesToUsd;
  return (
    rateKeys.every((key) => isPositiveFiniteNumber(ratesToUsd[key])) &&
    (value.source === 'tcmb' || value.source === 'frankfurter') &&
    isValidFxRateType(value.rateType) &&
    typeof value.effectiveDate === 'string' &&
    typeof value.fetchedAt === 'string' &&
    (value.bulletinNo === undefined || typeof value.bulletinNo === 'string')
  );
}

const ALLOWED_LOGO_DATA_URL_REGEX =
  /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/i;

function isValidLogoDataUrl(value: unknown): boolean {
  if (value === undefined || value === '') {
    return true;
  }
  return typeof value === 'string' && ALLOWED_LOGO_DATA_URL_REGEX.test(value.trim());
}

function isValidExporterProfile(value: unknown): value is ExporterProfile {
  if (!isRecord(value)) {
    return false;
  }
  const requiredStringKeys: (keyof ExporterProfile)[] = [
    'companyName',
    'address',
    'city',
    'country',
    'taxId',
    'contactName',
    'email',
    'phone',
    'bankName',
    'iban',
    'swiftBic',
    'accountHolder',
  ];
  return (
    requiredStringKeys.every((key) => typeof value[key] === 'string') &&
    isValidLogoDataUrl(value.logoDataUrl)
  );
}

function isValidConsigneeProfile(value: unknown): value is ConsigneeProfile {
  if (!isRecord(value)) {
    return false;
  }
  const requiredStringKeys: (keyof ConsigneeProfile)[] = [
    'companyName',
    'address',
    'city',
    'country',
    'taxId',
    'contactName',
    'email',
    'phone',
  ];
  return requiredStringKeys.every((key) => typeof value[key] === 'string');
}

function isValidCommercialTerms(value: unknown): value is CommercialTerms {
  if (!isRecord(value)) {
    return false;
  }
  const requiredStringKeys: (keyof CommercialTerms)[] = [
    'proformaNo',
    'issueDate',
    'validityDate',
    'portOfLoading',
    'portOfDischarge',
    'countryOfOrigin',
    'paymentTerms',
    'leadTime',
  ];
  return (
    requiredStringKeys.every((key) => typeof value[key] === 'string') &&
    (value.notes === undefined || typeof value.notes === 'string') &&
    (value.invoiceNo === undefined || typeof value.invoiceNo === 'string') &&
    (value.invoiceDate === undefined ||
      typeof value.invoiceDate === 'string') &&
    (value.packingListNo === undefined ||
      typeof value.packingListNo === 'string') &&
    (value.originDeclaration === undefined ||
      typeof value.originDeclaration === 'string') &&
    (value.paymentDeclaration === undefined ||
      typeof value.paymentDeclaration === 'string')
  );
}

function isValidQuoteEntry(value: unknown): value is Quote {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    (value.parentQuoteId === undefined ||
      typeof value.parentQuoteId === 'string') &&
    (value.revisionNumber === undefined ||
      (isFiniteNumber(value.revisionNumber) &&
        Number.isInteger(value.revisionNumber) &&
        value.revisionNumber >= 0)) &&
    (value.changeNote === undefined || typeof value.changeNote === 'string') &&
    Array.isArray(value.products) &&
    value.products.every(isValidProductLineItem) &&
    isValidLogistics(value.logistics) &&
    isValidCurrencySettings(value.currency) &&
    isValidProfitMode(value.profitMode) &&
    isFiniteNumber(value.profitRatePct) &&
    isValidExporterProfile(value.exporter) &&
    isValidConsigneeProfile(value.consignee) &&
    isValidCommercialTerms(value.terms)
  );
}

export function loadSavedQuotes(): Quote[] {
  const parsed = readJson<unknown>(SAVED_QUOTES_STORAGE_KEY);
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed.filter(isValidQuoteEntry);
}

export function saveQuoteWithStatus(quote: Quote): {
  quotes: Quote[];
  saved: boolean;
} {
  const current = loadSavedQuotes();
  const nowIso = new Date().toISOString();
  const updated: Quote = {
    ...cloneQuote(quote),
    createdAt: quote.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const remaining = current.filter((item) => item.id !== updated.id);
  const next = [updated, ...remaining];
  const saved = writeJson(SAVED_QUOTES_STORAGE_KEY, next);
  return { quotes: saved ? next : current, saved };
}

export function saveQuoteToStorage(quote: Quote): Quote[] {
  return saveQuoteWithStatus(quote).quotes;
}

export function duplicateQuoteInStorage(id: string): {
  quotes: Quote[];
  duplicated: Quote | null;
  saved: boolean;
} {
  const current = loadSavedQuotes();
  const source = current.find((item) => item.id === id);
  if (!source) {
    return { quotes: current, duplicated: null, saved: false };
  }

  const nowIso = new Date().toISOString();
  const cloned = cloneQuote(source);
  const duplicated: Quote = {
    ...cloned,
    id: generateQuoteId(),
    name: `${cloned.name} (Kopya)`,
    createdAt: nowIso,
    updatedAt: nowIso,
    terms: {
      ...cloned.terms,
      proformaNo: buildCopyProformaNo(cloned.terms.proformaNo),
    },
  };
  delete duplicated.parentQuoteId;
  delete duplicated.revisionNumber;
  delete duplicated.changeNote;

  const next = [duplicated, ...current];
  const saved = writeJson(SAVED_QUOTES_STORAGE_KEY, next);
  return {
    quotes: saved ? next : current,
    duplicated: saved ? duplicated : null,
    saved,
  };
}

function buildRevisionProformaNo(
  existing: string,
  revisionNumber: number,
): string {
  const base = existing.trim().replace(/-Rev\.\d+$/i, '');
  return base ? `${base}-Rev.${revisionNumber}` : `Rev.${revisionNumber}`;
}

export function createQuoteRevisionInStorage(
  quote: Quote,
  changeNote?: string,
): {
  quotes: Quote[];
  revision: Quote | null;
  saved: boolean;
} {
  const current = loadSavedQuotes();
  const rootId = quote.parentQuoteId || quote.id;
  const family = current.filter(
    (q) => q.id === rootId || q.parentQuoteId === rootId,
  );
  const nextRev =
    Math.max(
      quote.revisionNumber ?? 0,
      ...family.map((q) => q.revisionNumber ?? 0),
    ) + 1;

  const nowIso = new Date().toISOString();
  const cloned = cloneQuote(quote);
  const trimmedNote = changeNote?.trim();

  const revision: Quote = {
    ...cloned,
    id: generateQuoteId(),
    parentQuoteId: rootId,
    revisionNumber: nextRev,
    ...(trimmedNote ? { changeNote: trimmedNote } : { changeNote: undefined }),
    createdAt: nowIso,
    updatedAt: nowIso,
    terms: {
      ...cloned.terms,
      proformaNo: buildRevisionProformaNo(cloned.terms.proformaNo, nextRev),
    },
  };

  let next: Quote[];
  if (family.length === 0) {
    const baseline: Quote = {
      ...cloneQuote(quote),
      id: rootId,
      revisionNumber: quote.revisionNumber ?? 0,
      createdAt: quote.createdAt || nowIso,
      updatedAt: quote.updatedAt || nowIso,
    };
    next = [revision, baseline, ...current];
  } else {
    next = [revision, ...current];
  }

  const saved = writeJson(SAVED_QUOTES_STORAGE_KEY, next);
  return {
    quotes: saved ? next : current,
    revision: saved ? revision : null,
    saved,
  };
}

export function deleteQuoteWithStatus(id: string): {
  quotes: Quote[];
  saved: boolean;
} {
  const current = loadSavedQuotes();
  const next = current.filter((item) => item.id !== id);
  const saved = writeJson(SAVED_QUOTES_STORAGE_KEY, next);
  return { quotes: saved ? next : current, saved };
}

export function deleteQuoteFromStorage(id: string): Quote[] {
  return deleteQuoteWithStatus(id).quotes;
}

export function loadExporterProfile(): ExporterProfile | null {
  const parsed = readJson<unknown>(EXPORTER_PROFILE_STORAGE_KEY);
  if (!isValidExporterProfile(parsed)) {
    return null;
  }
  return parsed;
}

export function saveExporterProfile(profile: ExporterProfile): boolean {
  return writeJson(EXPORTER_PROFILE_STORAGE_KEY, profile);
}

export function loadLastLiveRates(): LiveFxRatesSnapshot | null {
  const parsed = readJson<unknown>(LAST_LIVE_RATES_STORAGE_KEY);
  if (!isValidLiveFxRatesSnapshot(parsed)) {
    return null;
  }
  return parsed;
}

export function saveLastLiveRates(snapshot: LiveFxRatesSnapshot): boolean {
  return writeJson(LAST_LIVE_RATES_STORAGE_KEY, snapshot);
}

export const localStorageQuoteRepository: QuoteRepository = {
  loadAll: loadSavedQuotes,
  save: saveQuoteToStorage,
  saveWithStatus: saveQuoteWithStatus,
  duplicate: duplicateQuoteInStorage,
  createRevision: createQuoteRevisionInStorage,
  remove: deleteQuoteFromStorage,
  removeWithStatus: deleteQuoteWithStatus,
  loadExporterProfile,
  saveExporterProfile,
  loadLastLiveRates,
  saveLastLiveRates,
};
