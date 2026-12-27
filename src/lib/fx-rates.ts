import type {
  Currency,
  FxRateType,
  LiveFxRatesSnapshot,
} from '@/types/trade';
import { roundCurrency } from './trade-calculator';

export const TCMB_TODAY_XML_URL = 'https://www.tcmb.gov.tr/kurlar/today.xml';
export const FRANKFURTER_LATEST_URL =
  'https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,GBP,TRY';
export const FX_CACHE_FRESH_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
export const FX_FALLBACK_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const FX_CACHE_STALE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const FETCH_TIMEOUT_MS = 6000;
const FRANKFURTER_FALLBACK_WARNING =
  'TCMB erişilemediği için ECB (Frankfurter) referans kurları kullanıldı.';

export interface LiveFxRatesResponse extends LiveFxRatesSnapshot {
  cached: boolean;
  stale: boolean;
  warning?: string;
}

export class FxRatesUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FxRatesUnavailableError';
  }
}

interface CacheEntry {
  data: LiveFxRatesSnapshot;
  cachedAt: number;
  warning?: string;
}

const fxRatesCache = new Map<FxRateType, CacheEntry>();

export function clearFxRatesCache(): void {
  fxRatesCache.clear();
}

function parsePositiveFloat(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function extractXmlTag(block: string, tagName: string): string | undefined {
  const regex = new RegExp(`<${tagName}>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(regex);
  return match?.[1]?.trim();
}

function parseTcmbEffectiveDate(
  attrs: string,
  fallbackDate: string,
): string {
  // Prefer Turkish DD.MM.YYYY attribute ("Tarih")
  const tarihMatch = attrs.match(/\bTarih=["'](\d{2})\.(\d{2})\.(\d{4})["']/i);
  if (tarihMatch) {
    return `${tarihMatch[3]}-${tarihMatch[2]}-${tarihMatch[1]}`;
  }

  // Fallback to US MM/DD/YYYY attribute ("Date")
  const dateMatch = attrs.match(/\bDate=["'](\d{2})\/(\d{2})\/(\d{4})["']/i);
  if (dateMatch) {
    return `${dateMatch[3]}-${dateMatch[1]}-${dateMatch[2]}`;
  }

  return fallbackDate;
}

/**
 * Parses TCMB daily XML (`today.xml`) and converts TRY-based quotes into
 * `ratesToUsd` (`1 USD = ratesToUsd[currency]`).
 */
export function parseTcmbXml(
  xml: string,
  rateType: FxRateType,
  fallbackDate = new Date().toISOString().slice(0, 10),
): {
  ratesToUsd: Record<Currency, number>;
  effectiveDate: string;
  bulletinNo?: string;
} {
  const rootMatch = xml.match(/<Tarih_Date\b([^>]*)>/i);
  const rootAttrs = rootMatch?.[1] ?? '';
  const effectiveDate = parseTcmbEffectiveDate(rootAttrs, fallbackDate);
  const bulletinMatch = rootAttrs.match(/\bBulten_No=["']([^"']+)["']/i);
  const bulletinNo = bulletinMatch?.[1]?.trim() || undefined;

  const tryPerUnit = new Map<string, number>();
  const currencyRegex = /<Currency\b([^>]*)>([\s\S]*?)<\/Currency>/gi;
  let match: RegExpExecArray | null;

  while ((match = currencyRegex.exec(xml)) !== null) {
    const attrs = match[1];
    const body = match[2];
    const codeMatch = attrs.match(/\b(?:CurrencyCode|Kod)=["']([A-Z]{3})["']/i);
    const code = codeMatch?.[1]?.toUpperCase();

    if (code !== 'USD' && code !== 'EUR' && code !== 'GBP') {
      continue;
    }

    const rawUnit = extractXmlTag(body, 'Unit');
    const unit = rawUnit ? parsePositiveFloat(rawUnit) : 1;
    if (!unit) {
      continue;
    }

    const selling = parsePositiveFloat(extractXmlTag(body, 'ForexSelling'));
    const buying = parsePositiveFloat(extractXmlTag(body, 'ForexBuying'));
    const chosen =
      rateType === 'buying' ? (buying ?? selling) : (selling ?? buying);

    if (chosen) {
      tryPerUnit.set(code, chosen / unit);
    }
  }

  const tryPerUsd = tryPerUnit.get('USD');
  const tryPerEur = tryPerUnit.get('EUR');
  const tryPerGbp = tryPerUnit.get('GBP');

  if (!tryPerUsd || !tryPerEur || !tryPerGbp) {
    throw new Error('TCMB XML yanıtında USD, EUR veya GBP kuru bulunamadı.');
  }

  const ratesToUsd: Record<Currency, number> = {
    USD: 1,
    TRY: roundCurrency(tryPerUsd, 4),
    EUR: roundCurrency(tryPerUsd / tryPerEur, 4),
    GBP: roundCurrency(tryPerUsd / tryPerGbp, 4),
  };

  return { ratesToUsd, effectiveDate, bulletinNo };
}

/**
 * Parses Frankfurter ECB JSON response (`base=USD&symbols=EUR,GBP,TRY`).
 */
export function parseFrankfurterJson(
  payload: unknown,
  fallbackDate = new Date().toISOString().slice(0, 10),
): {
  ratesToUsd: Record<Currency, number>;
  effectiveDate: string;
} {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Frankfurter yanıtı geçersiz.');
  }

  const record = payload as Record<string, unknown>;
  const rates = record.rates;
  if (!rates || typeof rates !== 'object' || Array.isArray(rates)) {
    throw new Error('Frankfurter yanıtında kur tablosu bulunamadı.');
  }

  const r = rates as Record<string, unknown>;
  const eur = r.EUR;
  const gbp = r.GBP;
  const tryRate = r.TRY;

  const isPos = (v: unknown): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v > 0;

  if (!isPos(eur) || !isPos(gbp) || !isPos(tryRate)) {
    throw new Error('Frankfurter yanıtında USD/EUR/GBP/TRY kurları eksik.');
  }

  const effectiveDate =
    typeof record.date === 'string' && record.date.trim().length > 0
      ? record.date.trim()
      : fallbackDate;

  return {
    ratesToUsd: {
      USD: 1,
      EUR: roundCurrency(eur, 4),
      GBP: roundCurrency(gbp, 4),
      TRY: roundCurrency(tryRate, 4),
    },
    effectiveDate,
  };
}

/**
 * Fetches live FX rates with server-side caching (6h fresh, 24h stale fallback)
 * and automatic TCMB -> Frankfurter (ECB) failover.
 */
export async function fetchLiveFxRates(options?: {
  rateType?: FxRateType;
  forceRefresh?: boolean;
  fetchImpl?: typeof fetch;
  now?: () => number;
}): Promise<LiveFxRatesResponse> {
  const rateType: FxRateType = options?.rateType ?? 'selling';
  const forceRefresh = options?.forceRefresh ?? false;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const now = options?.now ?? Date.now;

  const currentMs = now();
  const cached = fxRatesCache.get(rateType);
  const freshTtl =
    cached?.data.source === 'frankfurter'
      ? FX_FALLBACK_CACHE_TTL_MS
      : FX_CACHE_FRESH_TTL_MS;

  if (!forceRefresh && cached && currentMs - cached.cachedAt < freshTtl) {
    return {
      ...cached.data,
      cached: true,
      stale: false,
      ...(cached.warning ? { warning: cached.warning } : {}),
    };
  }

  const fetchedAt = new Date(currentMs).toISOString();
  const fallbackDate = fetchedAt.slice(0, 10);

  // 1. Primary provider: TCMB daily XML
  try {
    const res = await fetchImpl(TCMB_TODAY_XML_URL, {
      headers: { Accept: 'application/xml, text/xml' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`TCMB HTTP ${res.status}`);
    }
    const xml = await res.text();
    const parsed = parseTcmbXml(xml, rateType, fallbackDate);
    const snapshot: LiveFxRatesSnapshot = {
      ratesToUsd: parsed.ratesToUsd,
      source: 'tcmb',
      rateType,
      effectiveDate: parsed.effectiveDate,
      fetchedAt,
      ...(parsed.bulletinNo ? { bulletinNo: parsed.bulletinNo } : {}),
    };
    fxRatesCache.set(rateType, { data: snapshot, cachedAt: currentMs });
    return {
      ...snapshot,
      cached: false,
      stale: false,
    };
  } catch {
    // Proceed to fallback provider
  }

  // 2. Fallback provider: Frankfurter (ECB)
  try {
    const res = await fetchImpl(FRANKFURTER_LATEST_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`Frankfurter HTTP ${res.status}`);
    }
    const json: unknown = await res.json();
    const parsed = parseFrankfurterJson(json, fallbackDate);
    const snapshot: LiveFxRatesSnapshot = {
      ratesToUsd: parsed.ratesToUsd,
      source: 'frankfurter',
      rateType,
      effectiveDate: parsed.effectiveDate,
      fetchedAt,
    };
    fxRatesCache.set(rateType, {
      data: snapshot,
      cachedAt: currentMs,
      warning: FRANKFURTER_FALLBACK_WARNING,
    });
    return {
      ...snapshot,
      cached: false,
      stale: false,
      warning: FRANKFURTER_FALLBACK_WARNING,
    };
  } catch {
    // Proceed to stale cache fallback
  }

  // 3. Stale cache fallback (< 24h)
  if (cached && currentMs - cached.cachedAt < FX_CACHE_STALE_TTL_MS) {
    return {
      ...cached.data,
      cached: true,
      stale: true,
      warning:
        'Canlı kur sağlayıcılarına ulaşılamadı; önbellekteki son geçerli kurlar kullanıldı.',
    };
  }

  throw new FxRatesUnavailableError(
    'TCMB ve yedek kur sağlayıcısına şu anda ulaşılamıyor.',
  );
}
