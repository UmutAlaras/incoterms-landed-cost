import { describe, expect, it } from 'vitest';
import {
  compareQuoteRevisions,
  formatRevisionLabel,
  getQuoteFamilyId,
  getQuoteRevisions,
} from '@/lib/quote-diff';
import { createDemoQuote } from '@/lib/demo-scenarios';
import type { Quote } from '@/types/trade';

describe('quote-diff helpers', () => {
  it('groups and sorts revisions by revisionNumber ascending', () => {
    const rev0: Quote = { ...createDemoQuote(), id: 'root-1', revisionNumber: 0 };
    const rev2: Quote = {
      ...createDemoQuote(),
      id: 'r2',
      parentQuoteId: 'root-1',
      revisionNumber: 2,
    };
    const rev1: Quote = {
      ...createDemoQuote(),
      id: 'r1',
      parentQuoteId: 'root-1',
      revisionNumber: 1,
    };
    const other: Quote = { ...createDemoQuote(), id: 'other-family' };

    expect(getQuoteFamilyId(rev0)).toBe('root-1');
    expect(getQuoteFamilyId(rev1)).toBe('root-1');
    expect(formatRevisionLabel(rev0)).toBe('Rev.0');
    expect(formatRevisionLabel(rev2)).toBe('Rev.2');

    const family = getQuoteRevisions([rev2, other, rev0, rev1], 'root-1');
    expect(family.map((q) => q.id)).toEqual(['root-1', 'r1', 'r2']);
  });

  it('computes freight, FX, profit, SKU, and Incoterm price/profit diffs accurately', () => {
    const base = createDemoQuote();
    const target = structuredClone(base);
    target.id = 'rev-1';
    target.parentQuoteId = base.id;
    target.revisionNumber = 1;
    target.logistics.mainFreight = { amount: 2250, currency: 'EUR' }; // +400 EUR
    target.currency.ratesToUsd.TRY = 38.0; // changed from 36.5
    target.profitRatePct = 22; // changed from 18
    target.products.push({
      id: 'sku-new-sensor',
      name: 'Pressure Sensor',
      hsCode: '9026.20.20.00.00',
      quantity: 50,
      unit: 'pcs',
      unitCost: { amount: 20, currency: 'EUR' },
      unitNetWeightKg: 0.2,
      unitGrossWeightKg: 0.25,
      totalCbm: 0.1,
    });
    target.products = target.products.filter((p) => p.id !== 'sku-hydraulic-fitting');

    const diff = compareQuoteRevisions(base, target);

    expect(diff.currencyChanged).toBe(false);
    expect(diff.logisticsChange.mainFreightDelta).toBeCloseTo(400, 6);
    expect(diff.fxRateChanges).toEqual([
      { currency: 'TRY', baseRate: 36.5, targetRate: 38.0, delta: 1.5 },
    ]);
    expect(diff.profitChange.deltaPct).toBe(4);
    expect(diff.productChange.addedSkus).toEqual(['Pressure Sensor']);
    expect(diff.productChange.removedSkus).toEqual([
      'Yüksek Basınçlı Hidrolik Bağlantı Rekoru',
    ]);
    expect(diff.incoterms.CIF.costDelta).not.toBe(0);
    expect(diff.incoterms.CIF.marginDeltaPct).toBeCloseTo(4, 6);
    expect(diff.incoterms.DDP.priceDeltaPct).not.toBeNull();
  });

  it('flags currency change when quoteCurrency differs between revisions', () => {
    const base = createDemoQuote();
    const target = structuredClone(base);
    target.currency.quoteCurrency = 'USD';

    const diff = compareQuoteRevisions(base, target);
    expect(diff.currencyChanged).toBe(true);
    expect(diff.baseCurrency).toBe('EUR');
    expect(diff.targetCurrency).toBe('USD');
  });
});
