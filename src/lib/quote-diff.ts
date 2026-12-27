import type { Currency, Incoterm, ProfitMode, Quote } from '@/types/trade';
import { calculateQuote } from './trade-calculator';

export interface FxRateDiffEntry {
  currency: Exclude<Currency, 'USD'>;
  baseRate: number;
  targetRate: number;
  delta: number;
}

export interface IncotermDiffEntry {
  incoterm: Incoterm;
  baseCost: number;
  targetCost: number;
  costDelta: number;
  basePrice: number;
  targetPrice: number;
  priceDelta: number;
  priceDeltaPct: number | null;
  baseProfit: number;
  targetProfit: number;
  profitDelta: number;
  baseMarginPct: number;
  targetMarginPct: number;
  marginDeltaPct: number;
}

export interface QuoteRevisionDiff {
  currencyChanged: boolean;
  baseCurrency: Currency;
  targetCurrency: Currency;
  fxRateChanges: FxRateDiffEntry[];
  baseFxBufferPct: number;
  targetFxBufferPct: number;
  fxBufferDelta: number;
  profitChange: {
    baseMode: ProfitMode;
    targetMode: ProfitMode;
    baseRatePct: number;
    targetRatePct: number;
    deltaPct: number;
  };
  logisticsChange: {
    baseMainFreight: number;
    targetMainFreight: number;
    mainFreightDelta: number;
    baseExportLogistics: number;
    targetExportLogistics: number;
    exportLogisticsDelta: number;
    baseDestinationCosts: number;
    targetDestinationCosts: number;
    destinationCostsDelta: number;
  };
  productChange: {
    baseSkuCount: number;
    targetSkuCount: number;
    baseProductCost: number;
    targetProductCost: number;
    productCostDelta: number;
    addedSkus: string[];
    removedSkus: string[];
  };
  incoterms: Record<Incoterm, IncotermDiffEntry>;
}

export function getQuoteFamilyId(
  quote: Pick<Quote, 'id' | 'parentQuoteId'>,
): string {
  return quote.parentQuoteId || quote.id;
}

export function formatRevisionLabel(
  quote: Pick<Quote, 'revisionNumber'>,
): string {
  return `Rev.${quote.revisionNumber ?? 0}`;
}

export function getQuoteRevisions(quotes: Quote[], familyId: string): Quote[] {
  return quotes
    .filter((q) => getQuoteFamilyId(q) === familyId)
    .sort((a, b) => {
      const revDiff = (a.revisionNumber ?? 0) - (b.revisionNumber ?? 0);
      if (revDiff !== 0) return revDiff;
      return a.updatedAt.localeCompare(b.updatedAt);
    });
}

function getSkuLabel(quote: Quote, id: string, fallbackName: string): string {
  const trimmed = fallbackName.trim();
  return trimmed || quote.products.find((p) => p.id === id)?.hsCode || id;
}

/**
 * Computes detailed cost, freight, FX, profit, SKU, and Incoterms® price diffs
 * between two revisions of a quote.
 */
export function compareQuoteRevisions(
  baseQuote: Quote,
  targetQuote: Quote,
): QuoteRevisionDiff {
  const baseRes = calculateQuote(baseQuote);
  const targetRes = calculateQuote(targetQuote);

  const fxKeys: Array<Exclude<Currency, 'USD'>> = ['EUR', 'GBP', 'TRY'];
  const fxRateChanges: FxRateDiffEntry[] = fxKeys
    .map((currency) => {
      const baseRate = baseQuote.currency.ratesToUsd[currency];
      const targetRate = targetQuote.currency.ratesToUsd[currency];
      return { currency, baseRate, targetRate, delta: targetRate - baseRate };
    })
    .filter((entry) => Math.abs(entry.delta) > 1e-9);

  const baseSkuIds = new Set(baseQuote.products.map((p) => p.id));
  const targetSkuIds = new Set(targetQuote.products.map((p) => p.id));

  const addedSkus = targetQuote.products
    .filter((p) => !baseSkuIds.has(p.id))
    .map((p) => getSkuLabel(targetQuote, p.id, p.name));
  const removedSkus = baseQuote.products
    .filter((p) => !targetSkuIds.has(p.id))
    .map((p) => getSkuLabel(baseQuote, p.id, p.name));

  const incotermsList: Incoterm[] = ['EXW', 'FOB', 'CIF', 'DDP'];
  const incoterms = {} as Record<Incoterm, IncotermDiffEntry>;

  for (const term of incotermsList) {
    const b = baseRes.incoterms[term];
    const t = targetRes.incoterms[term];
    const priceDelta = t.recommendedPrice - b.recommendedPrice;
    incoterms[term] = {
      incoterm: term,
      baseCost: b.totalCost,
      targetCost: t.totalCost,
      costDelta: t.totalCost - b.totalCost,
      basePrice: b.recommendedPrice,
      targetPrice: t.recommendedPrice,
      priceDelta,
      priceDeltaPct: b.recommendedPrice > 0 ? (priceDelta / b.recommendedPrice) * 100 : null,
      baseProfit: b.netProfit,
      targetProfit: t.netProfit,
      profitDelta: t.netProfit - b.netProfit,
      baseMarginPct: b.grossMarginPct,
      targetMarginPct: t.grossMarginPct,
      marginDeltaPct: t.grossMarginPct - b.grossMarginPct,
    };
  }

  return {
    currencyChanged:
      baseQuote.currency.quoteCurrency !== targetQuote.currency.quoteCurrency,
    baseCurrency: baseQuote.currency.quoteCurrency,
    targetCurrency: targetQuote.currency.quoteCurrency,
    fxRateChanges,
    baseFxBufferPct: baseQuote.currency.fxRiskBufferPct,
    targetFxBufferPct: targetQuote.currency.fxRiskBufferPct,
    fxBufferDelta:
      targetQuote.currency.fxRiskBufferPct - baseQuote.currency.fxRiskBufferPct,
    profitChange: {
      baseMode: baseQuote.profitMode,
      targetMode: targetQuote.profitMode,
      baseRatePct: baseQuote.profitRatePct,
      targetRatePct: targetQuote.profitRatePct,
      deltaPct: targetQuote.profitRatePct - baseQuote.profitRatePct,
    },
    logisticsChange: {
      baseMainFreight: baseRes.totals.mainFreightCost,
      targetMainFreight: targetRes.totals.mainFreightCost,
      mainFreightDelta:
        targetRes.totals.mainFreightCost - baseRes.totals.mainFreightCost,
      baseExportLogistics: baseRes.totals.exportLogisticsCost,
      targetExportLogistics: targetRes.totals.exportLogisticsCost,
      exportLogisticsDelta:
        targetRes.totals.exportLogisticsCost -
        baseRes.totals.exportLogisticsCost,
      baseDestinationCosts: baseRes.totals.destinationCosts,
      targetDestinationCosts: targetRes.totals.destinationCosts,
      destinationCostsDelta:
        targetRes.totals.destinationCosts - baseRes.totals.destinationCosts,
    },
    productChange: {
      baseSkuCount: baseQuote.products.length,
      targetSkuCount: targetQuote.products.length,
      baseProductCost: baseRes.totals.productBaseCost,
      targetProductCost: targetRes.totals.productBaseCost,
      productCostDelta:
        targetRes.totals.productBaseCost - baseRes.totals.productBaseCost,
      addedSkus,
      removedSkus,
    },
    incoterms,
  };
}
