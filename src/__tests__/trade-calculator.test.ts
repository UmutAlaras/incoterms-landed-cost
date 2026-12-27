import { describe, expect, it } from 'vitest';
import {
  applyProfit,
  calculateCifInsurance,
  calculateQuote,
  convertCurrency,
  roundCurrency,
} from '@/lib/trade-calculator';
import { createDemoQuote, createEmptyQuote, DEFAULT_RATES_TO_USD } from '@/lib/demo-scenarios';
import {
  formatMoney,
  formatMoneyIso,
  formatPercent,
  getIncotermLocation,
  getUnitSummary,
} from '@/lib/format';
import type { CurrencySettings, Incoterm, Quote } from '@/types/trade';

const baseSettings: CurrencySettings = {
  quoteCurrency: 'EUR',
  ratesToUsd: { ...DEFAULT_RATES_TO_USD },
  fxRiskBufferPct: 2,
};

describe('roundCurrency', () => {
  it('avoids floating-point drift on boundary values', () => {
    expect(roundCurrency(1.005)).toBe(1.01);
    expect(roundCurrency(19.995)).toBe(20);
    expect(roundCurrency(-1.005)).toBe(-1.01);
    expect(roundCurrency(35.855)).toBe(35.86);
    expect(roundCurrency(1.0049999)).toBe(1);
    expect(roundCurrency(123.4567, 3)).toBe(123.457);
  });

  it('guards against non-finite values and -0', () => {
    expect(roundCurrency(Number.NaN)).toBe(0);
    expect(roundCurrency(Number.POSITIVE_INFINITY)).toBe(0);
    expect(roundCurrency(Number.NEGATIVE_INFINITY)).toBe(0);
    expect(Object.is(roundCurrency(-0.0001), 0)).toBe(true);
  });
});

describe('convertCurrency', () => {
  it('skips FX risk buffer for same-currency amounts', () => {
    const warnings: string[] = [];
    const result = convertCurrency(1000, 'EUR', baseSettings, warnings);
    expect(result).toBe(1000);
    expect(warnings).toHaveLength(0);
  });

  it('converts cross-currency exactly without buffer', () => {
    const settings: CurrencySettings = { ...baseSettings, fxRiskBufferPct: 0 };
    const warnings: string[] = [];
    // 1000 USD -> EUR at 0.92
    expect(convertCurrency(1000, 'USD', settings, warnings)).toBeCloseTo(920, 10);
    // 36500 TRY -> EUR: 36500 * (0.92 / 36.5) = 920
    expect(convertCurrency(36500, 'TRY', settings, warnings)).toBeCloseTo(920, 10);
    expect(warnings).toHaveLength(0);
  });

  it('applies FX risk buffer on cross-currency conversions', () => {
    const warnings: string[] = [];
    // 1000 USD * 0.92 * 1.02 = 938.4
    expect(convertCurrency(1000, 'USD', baseSettings, warnings)).toBeCloseTo(
      938.4,
      10,
    );
    expect(warnings).toHaveLength(0);
  });

  it('guards against negative, NaN, and invalid/zero FX rates', () => {
    const negWarnings: string[] = [];
    expect(convertCurrency(-500, 'USD', baseSettings, negWarnings)).toBe(0);
    expect(negWarnings.length).toBeGreaterThan(0);

    const nanWarnings: string[] = [];
    expect(convertCurrency(Number.NaN, 'USD', baseSettings, nanWarnings)).toBe(0);
    expect(nanWarnings.length).toBeGreaterThan(0);

    const infWarnings: string[] = [];
    expect(
      convertCurrency(Number.POSITIVE_INFINITY, 'USD', baseSettings, infWarnings),
    ).toBe(0);
    expect(infWarnings.length).toBeGreaterThan(0);

    const badFromSettings: CurrencySettings = {
      ...baseSettings,
      ratesToUsd: { ...DEFAULT_RATES_TO_USD, TRY: 0 },
    };
    const zeroRateWarnings: string[] = [];
    expect(convertCurrency(100, 'TRY', badFromSettings, zeroRateWarnings)).toBe(0);
    expect(zeroRateWarnings.length).toBeGreaterThan(0);

    const badToSettings: CurrencySettings = {
      ...baseSettings,
      ratesToUsd: { ...DEFAULT_RATES_TO_USD, EUR: -0.92 },
    };
    const negRateWarnings: string[] = [];
    expect(convertCurrency(100, 'USD', badToSettings, negRateWarnings)).toBe(0);
    expect(negRateWarnings.length).toBeGreaterThan(0);
  });
});

describe('calculateCifInsurance', () => {
  it('computes exact ICC 110% CIF cargo insurance and satisfies self-consistency', () => {
    const cfr = 25000;
    const ratePct = 0.3;
    const r = ratePct / 100;
    const expected = (cfr * 1.1 * r) / (1 - 1.1 * r);

    const warnings: string[] = [];
    const insurance = calculateCifInsurance(cfr, ratePct, warnings);
    expect(insurance).toBeCloseTo(expected, 10);

    const cif = cfr + insurance;
    expect(insurance).toBeCloseTo(cif * 1.1 * r, 10);
    expect(warnings).toHaveLength(0);
  });

  it('returns 0 for zero rate or zero CFR value', () => {
    const warnings: string[] = [];
    expect(calculateCifInsurance(10000, 0, warnings)).toBe(0);
    expect(calculateCifInsurance(0, 0.5, warnings)).toBe(0);
    expect(warnings).toHaveLength(0);
  });

  it('clamps insurance rate to 90% when 1.1 * r >= 1 and records a warning', () => {
    const cfr = 10000;
    const expectedClamped = (cfr * 1.1 * 0.9) / (1 - 1.1 * 0.9);

    const warningsAtBoundary: string[] = [];
    const res1 = calculateCifInsurance(cfr, 90.91, warningsAtBoundary);
    expect(res1).toBeCloseTo(expectedClamped, 6);
    expect(warningsAtBoundary.length).toBeGreaterThan(0);

    const warningsHigh: string[] = [];
    const res2 = calculateCifInsurance(cfr, 120, warningsHigh);
    expect(res2).toBeCloseTo(expectedClamped, 6);
    expect(warningsHigh.length).toBeGreaterThan(0);
  });

  it('guards against negative and non-finite inputs', () => {
    const warnings: string[] = [];
    expect(calculateCifInsurance(-1000, 0.3, warnings)).toBe(0);
    expect(calculateCifInsurance(1000, -0.3, warnings)).toBe(0);
    expect(calculateCifInsurance(Number.NaN, 0.3, warnings)).toBe(0);
    expect(calculateCifInsurance(1000, Number.POSITIVE_INFINITY, warnings)).toBe(0);
    expect(warnings.length).toBeGreaterThanOrEqual(4);
  });
});

describe('applyProfit', () => {
  it('computes exact gross margin pricing', () => {
    const warnings: string[] = [];
    const res = applyProfit(800, 'margin', 20, warnings);
    expect(res.recommendedPrice).toBeCloseTo(1000, 10);
    expect(res.netProfit).toBeCloseTo(200, 10);
    expect(res.netProfit / res.recommendedPrice).toBeCloseTo(0.2, 10);
    expect(res.grossMarginPct).toBeCloseTo(20, 10);
    expect(warnings).toHaveLength(0);
  });

  it('computes exact cost markup pricing', () => {
    const warnings: string[] = [];
    const res = applyProfit(800, 'markup', 25, warnings);
    expect(res.recommendedPrice).toBeCloseTo(1000, 10);
    expect(res.netProfit).toBeCloseTo(200, 10);
    expect(res.netProfit / 800).toBeCloseTo(0.25, 10);
    expect(res.grossMarginPct).toBeCloseTo(20, 10);
    expect(warnings).toHaveLength(0);
  });

  it('clamps >=100% margin to 99.9% with a warning', () => {
    const warnings: string[] = [];
    const res = applyProfit(100, 'margin', 100, warnings);
    expect(res.recommendedPrice).toBeCloseTo(100 / (1 - 0.999), 6);
    expect(res.grossMarginPct).toBeCloseTo(99.9, 6);
    expect(warnings.length).toBeGreaterThan(0);

    const highWarnings: string[] = [];
    const resHigh = applyProfit(100, 'margin', 150, highWarnings);
    expect(resHigh.recommendedPrice).toBeCloseTo(100 / (1 - 0.999), 6);
    expect(highWarnings.length).toBeGreaterThan(0);
  });

  it('clamps negative profit rate to 0 with a warning', () => {
    const warnings: string[] = [];
    const res = applyProfit(500, 'markup', -15, warnings);
    expect(res.recommendedPrice).toBe(500);
    expect(res.netProfit).toBe(0);
    expect(res.grossMarginPct).toBe(0);
    expect(warnings.length).toBeGreaterThan(0);
  });
});

describe('calculateQuote', () => {
  it('computes the full demo scenario waterfall accurately', () => {
    const demo = createDemoQuote();
    const result = calculateQuote(demo);

    expect(result.quoteCurrency).toBe('EUR');
    expect(result.warnings).toHaveLength(0);

    const { totals, incoterms, lineItems } = result;

    // Multi-SKU physical aggregation
    expect(totals.totalUnits).toBe(400 + 150 + 600);
    expect(totals.totalNetWeightKg).toBeCloseTo(
      400 * 1.8 + 150 * 3.2 + 600 * 0.65,
      10,
    );
    expect(totals.totalGrossWeightKg).toBeCloseTo(
      400 * 2.05 + 150 * 3.6 + 600 * 0.78,
      10,
    );
    expect(totals.totalCbm).toBeCloseTo(3.2 + 4.8 + 1.9, 10);

    // Strictly ascending cost waterfall: EXW < FOB < CIF < DDP
    expect(incoterms.EXW.totalCost).toBeLessThan(incoterms.FOB.totalCost);
    expect(incoterms.FOB.totalCost).toBeLessThan(incoterms.CIF.totalCost);
    expect(incoterms.CIF.totalCost).toBeLessThan(incoterms.DDP.totalCost);

    // Compound DDP duty & VAT base check
    expect(totals.customsDutyCost).toBeCloseTo(
      totals.cifValue * (demo.logistics.customsDutyPct / 100),
      10,
    );
    expect(totals.importVatCost).toBeCloseTo(
      (totals.cifValue + totals.customsDutyCost) *
        (demo.logistics.importVatPct / 100),
      10,
    );

    // Self-consistency of ICC 110% CIF insurance
    const r = demo.logistics.insuranceRatePct / 100;
    expect(totals.insuranceCost).toBeCloseTo(totals.cifValue * 1.1 * r, 10);

    // Each Incoterm breakdown components sum exactly to recommendedPrice
    const terms: Incoterm[] = ['EXW', 'FOB', 'CIF', 'DDP'];
    for (const term of terms) {
      const b = incoterms[term];
      const componentSum =
        b.components.productBaseCost +
        b.components.exportPackaging +
        b.components.exportLogistics +
        b.components.mainFreight +
        b.components.insurance +
        b.components.destinationLogistics +
        b.components.customsDuty +
        b.components.importVat +
        b.components.netProfit;
      expect(Math.abs(componentSum - b.recommendedPrice)).toBeLessThan(1e-6);
      expect(b.grossMarginPct).toBeCloseTo(demo.profitRatePct, 8);
    }

    // Line items sum exactly to EXW recommended price
    const lineItemsTotal = lineItems.reduce(
      (acc, item) => acc + item.exwTotalSellingPrice,
      0,
    );
    expect(
      Math.abs(lineItemsTotal - incoterms.EXW.recommendedPrice),
    ).toBeLessThan(1e-6);

    const shareSum = lineItems.reduce((acc, item) => acc + item.costShare, 0);
    expect(shareSum).toBeCloseTo(1, 10);
  });

  it('handles empty products array and zero quantities safely', () => {
    const emptyProductsQuote: Quote = {
      ...createEmptyQuote(),
      products: [],
    };
    const resEmpty = calculateQuote(emptyProductsQuote);
    expect(resEmpty.totals.totalUnits).toBe(0);
    expect(resEmpty.totals.productBaseCost).toBe(0);
    expect(resEmpty.incoterms.EXW.unitLandedCost).toBe(0);
    expect(resEmpty.incoterms.EXW.unitSellingPrice).toBe(0);
    expect(resEmpty.lineItems).toHaveLength(0);
    expect(resEmpty.warnings).toHaveLength(0);

    const zeroQtyQuote = createDemoQuote();
    zeroQtyQuote.products = zeroQtyQuote.products.map((p) => ({
      ...p,
      quantity: 0,
    }));
    const resZero = calculateQuote(zeroQtyQuote);
    expect(resZero.totals.totalUnits).toBe(0);
    expect(resZero.totals.productBaseCost).toBe(0);
    expect(resZero.incoterms.DDP.unitLandedCost).toBe(0);
    for (const item of resZero.lineItems) {
      expect(item.costShare).toBe(0);
      expect(item.exwUnitSellingPrice).toBe(0);
      expect(item.exwTotalSellingPrice).toBe(0);
    }
  });

  it('sanitizes negative/NaN inputs and deduplicates repeated warnings across Incoterms', () => {
    const q = createDemoQuote();
    q.profitMode = 'margin';
    q.profitRatePct = 105; // triggers the same warning across all 4 Incoterms
    q.products[0].quantity = -5;
    q.products[1].unitNetWeightKg = Number.NaN;
    q.logistics.insuranceRatePct = 95;
    q.logistics.customsDutyPct = -10;

    const result = calculateQuote(q);
    expect(result.totals.customsDutyCost).toBe(0);
    expect(Number.isFinite(result.incoterms.DDP.recommendedPrice)).toBe(true);

    // Ensure warnings are strictly deduplicated
    const marginWarnings = result.warnings.filter((w) =>
      w.includes('Profit margin'),
    );
    expect(marginWarnings).toHaveLength(1);
    expect(new Set(result.warnings).size).toBe(result.warnings.length);
  });
});

describe('format helpers', () => {
  it('formats money, ISO money, percent, and incoterm locations cleanly', () => {
    expect(formatMoney(12450, 'EUR')).toBe('€12,450.00');
    expect(formatMoney(-12.5, 'USD')).toBe('-$12.50');
    expect(formatMoneyIso(12450, 'EUR')).toBe('EUR 12,450.00');
    expect(formatMoneyIso(-12.5, 'TRY')).toBe('-TRY 12.50');
    expect(formatPercent(18.5)).toBe('18.50%');

    const demo = createDemoQuote();
    expect(getIncotermLocation(demo, 'EXW')).toBe('İstanbul, Türkiye');
    expect(getIncotermLocation(demo, 'FOB')).toBe('Istanbul Ambarli Port, TR');
    expect(getIncotermLocation(demo, 'CIF')).toBe('Hamburg Port, DE');
    expect(getIncotermLocation(demo, 'DDP')).toBe('Hamburg, Germany');

    // DDP falls back to portOfDischarge when consignee city & country are empty
    const noConsigneeLoc = createDemoQuote();
    noConsigneeLoc.consignee.city = '   ';
    noConsigneeLoc.consignee.country = '';
    expect(getIncotermLocation(noConsigneeLoc, 'DDP')).toBe(
      'Hamburg Port, DE',
    );
  });

  it('summarizes empty, single-unit, mixed-unit, and zero-quantity line items', () => {
    expect(getUnitSummary([])).toEqual({
      hasMixedUnits: false,
      singleUnit: null,
    });

    expect(
      getUnitSummary([
        { unit: 'pcs', quantity: 10 },
        { unit: 'pcs', quantity: 25 },
      ]),
    ).toEqual({
      hasMixedUnits: false,
      singleUnit: 'pcs',
    });

    expect(
      getUnitSummary([
        { unit: 'pcs', quantity: 400 },
        { unit: 'set', quantity: 150 },
      ]),
    ).toEqual({
      hasMixedUnits: true,
      singleUnit: null,
    });

    // Zero-quantity items are ignored when positive-quantity items exist
    expect(
      getUnitSummary([
        { unit: 'kg', quantity: 50 },
        { unit: 'pallet', quantity: 0 },
      ]),
    ).toEqual({
      hasMixedUnits: false,
      singleUnit: 'kg',
    });

    // Falls back to all items when every item has zero quantity
    expect(
      getUnitSummary([
        { unit: 'kg', quantity: 0 },
        { unit: 'box', quantity: 0 },
      ]),
    ).toEqual({
      hasMixedUnits: true,
      singleUnit: null,
    });
  });
});
