import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import {
  clearFxRatesCache,
  fetchLiveFxRates,
  FRANKFURTER_LATEST_URL,
  FX_CACHE_FRESH_TTL_MS,
  FX_FALLBACK_CACHE_TTL_MS,
  FxRatesUnavailableError,
  parseFrankfurterJson,
  parseTcmbXml,
  TCMB_TODAY_XML_URL,
} from '@/lib/fx-rates';
import { GET } from '@/app/api/rates/route';

const SAMPLE_TCMB_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Tarih_Date Tarih="26.12.2026" Date="12/26/2026" Bulten_No="2026/248">
  <Currency CrossOrder="0" Kod="USD" CurrencyCode="USD">
    <Unit>1</Unit>
    <ForexBuying>36.4000</ForexBuying>
    <ForexSelling>36.5000</ForexSelling>
  </Currency>
  <Currency CrossOrder="9" Kod="EUR" CurrencyCode="EUR">
    <Unit>1</Unit>
    <ForexBuying>39.5000</ForexBuying>
    <ForexSelling>39.6739</ForexSelling>
  </Currency>
  <Currency CrossOrder="10" Kod="GBP" CurrencyCode="GBP">
    <Unit>1</Unit>
    <ForexBuying>46.0000</ForexBuying>
    <ForexSelling>46.2025</ForexSelling>
  </Currency>
</Tarih_Date>`;

const SAMPLE_FRANKFURTER_JSON = {
  amount: 1,
  base: 'USD',
  date: '2026-12-24',
  rates: {
    EUR: 0.9215,
    GBP: 0.7892,
    TRY: 36.45,
  },
};

describe('parseTcmbXml', () => {
  it('parses selling rates, metadata, and computes cross rates relative to 1 USD', () => {
    const parsed = parseTcmbXml(SAMPLE_TCMB_XML, 'selling');
    expect(parsed.effectiveDate).toBe('2026-12-26');
    expect(parsed.bulletinNo).toBe('2026/248');
    expect(parsed.ratesToUsd.USD).toBe(1);
    expect(parsed.ratesToUsd.TRY).toBe(36.5);
    expect(parsed.ratesToUsd.EUR).toBeCloseTo(36.5 / 39.6739, 4);
    expect(parsed.ratesToUsd.GBP).toBeCloseTo(36.5 / 46.2025, 4);
  });

  it('parses buying rates, handles Unit > 1, and falls back to US Date attribute', () => {
    const xml = `<Tarih_Date Date="12/20/2026">
      <Currency Kod="USD"><Unit>1</Unit><ForexBuying>36.00</ForexBuying><ForexSelling>36.20</ForexSelling></Currency>
      <Currency Kod="EUR"><Unit>10</Unit><ForexBuying>400.00</ForexBuying><ForexSelling>405.00</ForexSelling></Currency>
      <Currency Kod="GBP"><Unit>1</Unit><ForexBuying>45.00</ForexBuying><ForexSelling>45.50</ForexSelling></Currency>
    </Tarih_Date>`;
    const parsed = parseTcmbXml(xml, 'buying');
    expect(parsed.effectiveDate).toBe('2026-12-20');
    expect(parsed.bulletinNo).toBeUndefined();
    expect(parsed.ratesToUsd).toEqual({
      USD: 1,
      TRY: 36,
      EUR: 0.9,
      GBP: 0.8,
    });
  });

  it('throws when required currencies are missing or invalid', () => {
    expect(() =>
      parseTcmbXml('<Tarih_Date Tarih="26.12.2026"></Tarih_Date>', 'selling'),
    ).toThrow();
  });
});

describe('parseFrankfurterJson', () => {
  it('parses valid ECB/Frankfurter JSON payload', () => {
    const parsed = parseFrankfurterJson(SAMPLE_FRANKFURTER_JSON);
    expect(parsed.effectiveDate).toBe('2026-12-24');
    expect(parsed.ratesToUsd).toEqual({
      USD: 1,
      EUR: 0.9215,
      GBP: 0.7892,
      TRY: 36.45,
    });
  });

  it('throws on malformed or incomplete payloads', () => {
    expect(() => parseFrankfurterJson(null)).toThrow();
    expect(() => parseFrankfurterJson({ rates: { EUR: 0.92 } })).toThrow();
    expect(() =>
      parseFrankfurterJson({ rates: { EUR: -1, GBP: 0.8, TRY: 36 } }),
    ).toThrow();
  });
});

describe('fetchLiveFxRates', () => {
  beforeEach(() => {
    clearFxRatesCache();
  });

  afterEach(() => {
    clearFxRatesCache();
    vi.unstubAllGlobals();
  });

  it('fetches TCMB primary rates, caches per rateType, and honors forceRefresh', async () => {
    let time = Date.parse('2026-12-26T10:00:00.000Z');
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(SAMPLE_TCMB_XML, { status: 200 });
    });

    const first = await fetchLiveFxRates({
      rateType: 'selling',
      fetchImpl: fetchMock,
      now: () => time,
    });
    expect(first.source).toBe('tcmb');
    expect(first.rateType).toBe('selling');
    expect(first.cached).toBe(false);
    expect(first.stale).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      TCMB_TODAY_XML_URL,
      expect.any(Object),
    );

    // Fresh cache hit (no refetch)
    time += 1000;
    const second = await fetchLiveFxRates({
      rateType: 'selling',
      fetchImpl: fetchMock,
      now: () => time,
    });
    expect(second.cached).toBe(true);
    expect(second.stale).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Different rateType uses separate cache key
    const buying = await fetchLiveFxRates({
      rateType: 'buying',
      fetchImpl: fetchMock,
      now: () => time,
    });
    expect(buying.rateType).toBe('buying');
    expect(buying.cached).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // forceRefresh bypasses cache
    const refreshed = await fetchLiveFxRates({
      rateType: 'selling',
      forceRefresh: true,
      fetchImpl: fetchMock,
      now: () => time,
    });
    expect(refreshed.cached).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('falls back to Frankfurter when TCMB fails', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (url) => {
      if (String(url) === TCMB_TODAY_XML_URL) {
        return new Response('Service Unavailable', { status: 503 });
      }
      if (String(url) === FRANKFURTER_LATEST_URL) {
        return new Response(JSON.stringify(SAMPLE_FRANKFURTER_JSON), {
          status: 200,
        });
      }
      throw new Error(`Unexpected URL: ${String(url)}`);
    });

    const res = await fetchLiveFxRates({
      rateType: 'selling',
      fetchImpl: fetchMock,
    });
    expect(res.source).toBe('frankfurter');
    expect(res.cached).toBe(false);
    expect(res.stale).toBe(false);
    expect(res.warning).toContain('Frankfurter');
    expect(res.ratesToUsd.TRY).toBe(36.45);
  });

  it('returns stale cache within 24h when both providers fail, and throws after empty/expired cache', async () => {
    let time = Date.parse('2026-12-26T10:00:00.000Z');
    const okFetch = vi.fn<typeof fetch>(
      async () => new Response(SAMPLE_TCMB_XML, { status: 200 }),
    );
    await fetchLiveFxRates({
      rateType: 'selling',
      fetchImpl: okFetch,
      now: () => time,
    });

    // Advance past fresh TTL (6h) but within stale TTL (24h)
    time += FX_CACHE_FRESH_TTL_MS + 60_000;
    const failingFetch = vi.fn<typeof fetch>(async () => {
      throw new Error('Network error');
    });

    const stale = await fetchLiveFxRates({
      rateType: 'selling',
      fetchImpl: failingFetch,
      now: () => time,
    });
    expect(stale.cached).toBe(true);
    expect(stale.stale).toBe(true);
    expect(stale.warning).toBeTruthy();

    // Clear cache -> throws FxRatesUnavailableError
    clearFxRatesCache();
    await expect(
      fetchLiveFxRates({
        rateType: 'selling',
        fetchImpl: failingFetch,
        now: () => time,
      }),
    ).rejects.toBeInstanceOf(FxRatesUnavailableError);
  });
});

describe('GET /api/rates route handler', () => {
  beforeEach(() => {
    clearFxRatesCache();
  });

  afterEach(() => {
    clearFxRatesCache();
    vi.unstubAllGlobals();
  });

  it('returns 200 with Cache-Control for normal fetch, buying param, and no-store on refresh=1', async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response(SAMPLE_TCMB_XML, { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const resSelling = await GET(new NextRequest('http://localhost/api/rates'));
    expect(resSelling.status).toBe(200);
    expect(resSelling.headers.get('Cache-Control')).toContain('s-maxage=3600');
    const jsonSelling = (await resSelling.json()) as {
      source: string;
      rateType: string;
    };
    expect(jsonSelling.source).toBe('tcmb');
    expect(jsonSelling.rateType).toBe('selling');

    const resBuying = await GET(
      new NextRequest('http://localhost/api/rates?type=buying'),
    );
    expect(resBuying.status).toBe(200);
    const jsonBuying = (await resBuying.json()) as { rateType: string };
    expect(jsonBuying.rateType).toBe('buying');

    const resRefresh = await GET(
      new NextRequest('http://localhost/api/rates?refresh=1'),
    );
    expect(resRefresh.status).toBe(200);
    expect(resRefresh.headers.get('Cache-Control')).toBe('no-store');
  });

  it('returns 503 with no-store when all providers fail', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => {
        throw new Error('Offline');
      }),
    );

    const res = await GET(new NextRequest('http://localhost/api/rates'));
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const body = (await res.json()) as { error: string };
    expect(body.error).toBeTruthy();
  });

  it('preserves Frankfurter warning on cache hit within 15 min, retries TCMB after 15 min, and sets no-store header', async () => {
    let time = Date.parse('2026-12-26T10:00:00.000Z');
    const dateSpy = vi.spyOn(Date, 'now').mockImplementation(() => time);
    let tcmbAvailable = false;

    try {
      const fetchMock = vi.fn<typeof fetch>(async (url) => {
        if (String(url) === TCMB_TODAY_XML_URL) {
          return tcmbAvailable
            ? new Response(SAMPLE_TCMB_XML, { status: 200 })
            : new Response('Down', { status: 503 });
        }
        if (String(url) === FRANKFURTER_LATEST_URL) {
          return new Response(JSON.stringify(SAMPLE_FRANKFURTER_JSON), {
            status: 200,
          });
        }
        throw new Error(`Unexpected URL: ${String(url)}`);
      });
      vi.stubGlobal('fetch', fetchMock);

      const first = await fetchLiveFxRates({
        rateType: 'selling',
        fetchImpl: fetchMock,
        now: () => time,
      });
      expect(first.source).toBe('frankfurter');
      expect(first.warning).toContain('Frankfurter');

      // Within 15 min: returns cached fallback WITH warning intact
      time += FX_FALLBACK_CACHE_TTL_MS - 1000;
      const cachedFallback = await fetchLiveFxRates({
        rateType: 'selling',
        fetchImpl: fetchMock,
        now: () => time,
      });
      expect(cachedFallback.cached).toBe(true);
      expect(cachedFallback.source).toBe('frankfurter');
      expect(cachedFallback.warning).toContain('Frankfurter');

      // Route handler must send no-store on Frankfurter fallback responses
      const routeRes = await GET(new NextRequest('http://localhost/api/rates'));
      expect(routeRes.status).toBe(200);
      expect(routeRes.headers.get('Cache-Control')).toBe('no-store');

      // After 15 min: retries TCMB and recovers primary rates
      tcmbAvailable = true;
      time += 2000;
      const recovered = await fetchLiveFxRates({
        rateType: 'selling',
        fetchImpl: fetchMock,
        now: () => time,
      });
      expect(recovered.source).toBe('tcmb');
      expect(recovered.cached).toBe(false);
      expect(recovered.warning).toBeUndefined();
    } finally {
      dateSpy.mockRestore();
    }
  });
});
