import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EXPORTER_PROFILE_STORAGE_KEY,
  localStorageQuoteRepository,
  SAVED_QUOTES_STORAGE_KEY,
} from '@/lib/storage';
import { createDemoQuote } from '@/lib/demo-scenarios';
import type { Quote } from '@/types/trade';

function createMemoryStorage() {
  const store = new Map<string, string>();
  let throwOnSet: Error | null = null;

  const storage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      if (throwOnSet) {
        throw throwOnSet;
      }
      store.set(key, value);
    },
  };

  return {
    storage,
    setQuotaError(error: Error | null) {
      throwOnSet = error;
    },
    seed(key: string, value: unknown) {
      store.set(key, JSON.stringify(value));
    },
  };
}

describe('localStorageQuoteRepository', () => {
  let memory: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    memory = createMemoryStorage();
    vi.stubGlobal('window', { localStorage: memory.storage });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('saves quotes, loads them newest-first, duplicates, and removes them', () => {
    const q1: Quote = { ...createDemoQuote(), id: 'q-1', name: 'Quote One' };
    const q2: Quote = { ...createDemoQuote(), id: 'q-2', name: 'Quote Two' };

    const res1 = localStorageQuoteRepository.saveWithStatus(q1);
    expect(res1.saved).toBe(true);
    expect(res1.quotes.map((q) => q.id)).toEqual(['q-1']);

    const res2 = localStorageQuoteRepository.saveWithStatus(q2);
    expect(res2.saved).toBe(true);
    expect(res2.quotes.map((q) => q.id)).toEqual(['q-2', 'q-1']);

    const loaded = localStorageQuoteRepository.loadAll();
    expect(loaded.map((q) => q.id)).toEqual(['q-2', 'q-1']);

    const dup = localStorageQuoteRepository.duplicate('q-1');
    expect(dup.saved).toBe(true);
    expect(dup.duplicated).not.toBeNull();
    expect(dup.duplicated?.name).toBe('Quote One (Kopya)');
    expect(dup.duplicated?.terms.proformaNo).toBe('PI-2026-0142-COPY');
    expect(dup.quotes).toHaveLength(3);

    const rem = localStorageQuoteRepository.removeWithStatus('q-2');
    expect(rem.saved).toBe(true);
    expect(rem.quotes.some((q) => q.id === 'q-2')).toBe(false);
    expect(localStorageQuoteRepository.loadAll()).toHaveLength(2);
  });

  it('returns saved: false and preserves existing data when storage quota is exceeded', () => {
    const q1: Quote = { ...createDemoQuote(), id: 'q-1', name: 'Original' };
    expect(localStorageQuoteRepository.saveWithStatus(q1).saved).toBe(true);

    memory.setQuotaError(new Error('QuotaExceededError'));

    const q2: Quote = { ...createDemoQuote(), id: 'q-2', name: 'Overflow' };
    const saveRes = localStorageQuoteRepository.saveWithStatus(q2);
    expect(saveRes.saved).toBe(false);
    expect(saveRes.quotes.map((q) => q.id)).toEqual(['q-1']);

    const dupRes = localStorageQuoteRepository.duplicate('q-1');
    expect(dupRes.saved).toBe(false);
    expect(dupRes.duplicated).toBeNull();
    expect(dupRes.quotes.map((q) => q.id)).toEqual(['q-1']);

    const remRes = localStorageQuoteRepository.removeWithStatus('q-1');
    expect(remRes.saved).toBe(false);
    expect(remRes.quotes.map((q) => q.id)).toEqual(['q-1']);

    expect(
      localStorageQuoteRepository.saveExporterProfile(q1.exporter),
    ).toBe(false);

    // Underlying data stays intact
    memory.setQuotaError(null);
    expect(localStorageQuoteRepository.loadAll().map((q) => q.id)).toEqual([
      'q-1',
    ]);
  });

  it('filters out corrupted or structurally invalid quotes using deep validation', () => {
    const valid = { ...createDemoQuote(), id: 'valid-quote' };

    const missingEurRate = structuredClone(valid);
    missingEurRate.id = 'missing-eur-rate';
    delete (missingEurRate.currency.ratesToUsd as Record<string, unknown>).EUR;

    const nullUnitCostAmount = structuredClone(valid);
    nullUnitCostAmount.id = 'null-unit-cost';
    (nullUnitCostAmount.products[0].unitCost as unknown as Record<string, unknown>).amount =
      null;

    const invalidProfitMode = structuredClone(valid);
    invalidProfitMode.id = 'bad-profit-mode';
    (invalidProfitMode as unknown as Record<string, unknown>).profitMode =
      'invalid';

    const invalidUnit = structuredClone(valid);
    invalidUnit.id = 'bad-unit';
    (invalidUnit.products[0] as unknown as Record<string, unknown>).unit =
      'ton';

    const missingMainFreight = structuredClone(valid);
    missingMainFreight.id = 'missing-freight';
    delete (missingMainFreight.logistics as unknown as Record<string, unknown>)
      .mainFreight;

    memory.seed(SAVED_QUOTES_STORAGE_KEY, [
      valid,
      missingEurRate,
      nullUnitCostAmount,
      invalidProfitMode,
      invalidUnit,
      missingMainFreight,
      null,
      'not-an-object',
    ]);

    const loaded = localStorageQuoteRepository.loadAll();
    expect(loaded.map((q) => q.id)).toEqual(['valid-quote']);
  });

  it('validates exporter profile fields including optional logoDataUrl', () => {
    const validProfile = createDemoQuote().exporter;
    expect(localStorageQuoteRepository.saveExporterProfile(validProfile)).toBe(
      true,
    );
    expect(localStorageQuoteRepository.loadExporterProfile()).toEqual(
      validProfile,
    );

    const missingField = { ...validProfile } as Record<string, unknown>;
    delete missingField.swiftBic;
    memory.seed(EXPORTER_PROFILE_STORAGE_KEY, missingField);
    expect(localStorageQuoteRepository.loadExporterProfile()).toBeNull();

    const nonStringLogo = { ...validProfile, logoDataUrl: 12345 };
    memory.seed(EXPORTER_PROFILE_STORAGE_KEY, nonStringLogo);
    expect(localStorageQuoteRepository.loadExporterProfile()).toBeNull();
  });

  it('validates FX metadata on quotes and persists last live FX snapshot', () => {
    const withFxMeta: Quote = {
      ...createDemoQuote(),
      id: 'fx-meta-quote',
      currency: {
        ...createDemoQuote().currency,
        rateSource: 'tcmb',
        rateType: 'buying',
        ratesEffectiveDate: '2026-12-26',
        ratesFetchedAt: '2026-12-26T10:00:00.000Z',
      },
    };

    const invalidSource = structuredClone(withFxMeta);
    invalidSource.id = 'bad-source';
    (invalidSource.currency as unknown as Record<string, unknown>).rateSource =
      'ecb';

    const invalidType = structuredClone(withFxMeta);
    invalidType.id = 'bad-type';
    (invalidType.currency as unknown as Record<string, unknown>).rateType =
      'mid';

    memory.seed(SAVED_QUOTES_STORAGE_KEY, [
      withFxMeta,
      invalidSource,
      invalidType,
    ]);
    expect(localStorageQuoteRepository.loadAll().map((q) => q.id)).toEqual([
      'fx-meta-quote',
    ]);

    const snapshot = {
      ratesToUsd: { USD: 1, EUR: 0.92, GBP: 0.79, TRY: 36.5 },
      source: 'tcmb' as const,
      rateType: 'selling' as const,
      effectiveDate: '2026-12-26',
      fetchedAt: '2026-12-26T10:00:00.000Z',
      bulletinNo: '2026/248',
    };

    expect(localStorageQuoteRepository.saveLastLiveRates(snapshot)).toBe(true);
    expect(localStorageQuoteRepository.loadLastLiveRates()).toEqual(snapshot);

    // Reject malformed snapshot (non-positive rate / invalid source)
    memory.seed('incoterms_last_live_rates_v1', {
      ...snapshot,
      ratesToUsd: { ...snapshot.ratesToUsd, TRY: 0 },
    });
    expect(localStorageQuoteRepository.loadLastLiveRates()).toBeNull();
  });

  it('creates versioned revisions (auto Rev.0 baseline + Rev.1 + Rev.2), validates revisionNumber, and honors quota errors', () => {
    const base: Quote = { ...createDemoQuote(), id: 'quote-root' };
    const r1 = localStorageQuoteRepository.createRevision(
      base,
      'Navlun arttı',
    );
    expect(r1.saved).toBe(true);
    expect(r1.revision).not.toBeNull();
    expect(r1.revision?.parentQuoteId).toBe('quote-root');
    expect(r1.revision?.revisionNumber).toBe(1);
    expect(r1.revision?.changeNote).toBe('Navlun arttı');
    expect(r1.revision?.terms.proformaNo).toBe('PI-2026-0142-Rev.1');
    // Baseline Rev.0 also preserved
    expect(r1.quotes).toHaveLength(2);
    expect(r1.quotes.some((q) => q.id === 'quote-root')).toBe(true);

    const r2 = localStorageQuoteRepository.createRevision(
      r1.revision!,
      'Marj güncellendi',
    );
    expect(r2.saved).toBe(true);
    expect(r2.revision?.parentQuoteId).toBe('quote-root');
    expect(r2.revision?.revisionNumber).toBe(2);
    expect(r2.revision?.terms.proformaNo).toBe('PI-2026-0142-Rev.2');
    expect(r2.quotes).toHaveLength(3);

    // Invalid revisionNumber is filtered out
    const badRev = { ...base, id: 'bad-rev', revisionNumber: -1 };
    memory.seed(SAVED_QUOTES_STORAGE_KEY, [base, badRev]);
    expect(localStorageQuoteRepository.loadAll().map((q) => q.id)).toEqual([
      'quote-root',
    ]);

    // Quota error preserves existing quotes
    memory.setQuotaError(new Error('QuotaExceededError'));
    const failRev = localStorageQuoteRepository.createRevision(base, 'Fail');
    expect(failRev.saved).toBe(false);
    expect(failRev.revision).toBeNull();
    expect(failRev.quotes.map((q) => q.id)).toEqual(['quote-root']);
  });

  it('strips revision metadata when duplicating a revised quote', () => {
    const root: Quote = { ...createDemoQuote(), id: 'family-root' };
    const rev1 = localStorageQuoteRepository.createRevision(root, 'Rev 1 note');
    const rev2 = localStorageQuoteRepository.createRevision(
      rev1.revision!,
      'Rev 2 note',
    );
    expect(rev2.revision?.parentQuoteId).toBe('family-root');
    expect(rev2.revision?.revisionNumber).toBe(2);

    const dup = localStorageQuoteRepository.duplicate(rev2.revision!.id);
    expect(dup.saved).toBe(true);
    expect(dup.duplicated).not.toBeNull();
    expect(dup.duplicated?.parentQuoteId).toBeUndefined();
    expect(dup.duplicated?.revisionNumber).toBeUndefined();
    expect(dup.duplicated?.changeNote).toBeUndefined();
  });

  it('restricts exporter logoDataUrl to PNG/JPEG/WEBP base64 data URLs', () => {
    const baseProfile = createDemoQuote().exporter;

    expect(
      localStorageQuoteRepository.saveExporterProfile({
        ...baseProfile,
        logoDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      }),
    ).toBe(true);
    expect(localStorageQuoteRepository.loadExporterProfile()).not.toBeNull();

    for (const badUrl of [
      'javascript:alert(1)',
      'data:image/svg+xml;base64,PHN2Zz4=',
      'https://example.com/logo.png',
    ]) {
      memory.seed(EXPORTER_PROFILE_STORAGE_KEY, {
        ...baseProfile,
        logoDataUrl: badUrl,
      });
      expect(
        localStorageQuoteRepository.loadExporterProfile(),
        `Expected ${badUrl} to be rejected`,
      ).toBeNull();
    }
  });
});
