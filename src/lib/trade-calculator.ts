import type {
  Currency,
  CurrencySettings,
  Incoterm,
  IncotermBreakdown,
  IncotermCostComponents,
  LineItemCalculation,
  MoneyAmount,
  ProfitMode,
  Quote,
  QuoteCalculationResult,
  QuoteTotals,
} from '@/types/trade';

const ICC_COVERAGE_MULTIPLIER = 1.1;
const MAX_INSURANCE_RATE_PCT = 90;
const MAX_MARGIN_RATE_PCT = 99.9;

function sanitizeNonNegative(
  value: number,
  label: string,
  warnings?: string[],
): number {
  if (!Number.isFinite(value)) {
    warnings?.push(`${label} is invalid and was treated as 0.`);
    return 0;
  }
  if (value < 0) {
    warnings?.push(`${label} cannot be negative and was treated as 0.`);
    return 0;
  }
  return value;
}

/**
 * Rounds a numeric value to the requested number of decimal places.
 * Guards against non-finite numbers and applies a scaled Number.EPSILON bias
 * to eliminate IEEE-754 drift (e.g. 1.005 -> 1.01, 19.995 -> 20).
 */
export function roundCurrency(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const safeDecimals =
    Number.isFinite(decimals) && decimals >= 0 ? Math.trunc(decimals) : 0;
  const factor = 10 ** safeDecimals;
  const sign = value < 0 ? -1 : 1;
  const scaled = Math.abs(value) * factor;
  const rounded =
    sign * (Math.round(scaled + Number.EPSILON * Math.max(1, scaled)) / factor);
  return rounded === 0 ? 0 : rounded;
}

/**
 * Converts a monetary amount from `from` currency into `settings.quoteCurrency`.
 * Applies the FX risk buffer ONLY on cross-currency conversions (`from !== quoteCurrency`).
 */
export function convertCurrency(
  amount: number,
  from: Currency,
  settings: CurrencySettings,
  warnings?: string[],
): number {
  const safeAmount = sanitizeNonNegative(amount, 'Amount', warnings);

  const fromRate = settings.ratesToUsd[from];
  const toRate = settings.ratesToUsd[settings.quoteCurrency];

  if (!Number.isFinite(fromRate) || fromRate <= 0) {
    warnings?.push(`Invalid exchange rate for ${from}; converted value set to 0.`);
    return 0;
  }
  if (!Number.isFinite(toRate) || toRate <= 0) {
    warnings?.push(
      `Invalid exchange rate for ${settings.quoteCurrency}; converted value set to 0.`,
    );
    return 0;
  }

  const raw = safeAmount * (toRate / fromRate);
  if (!Number.isFinite(raw)) {
    warnings?.push(`Currency conversion overflow for ${from}; value set to 0.`);
    return 0;
  }

  if (from === settings.quoteCurrency) {
    return raw;
  }

  const safeBuffer = sanitizeNonNegative(
    settings.fxRiskBufferPct,
    'FX risk buffer',
    warnings,
  );
  const buffered = safeBuffer > 0 ? raw * (1 + safeBuffer / 100) : raw;

  if (!Number.isFinite(buffered)) {
    warnings?.push(`Currency conversion overflow for ${from}; value set to 0.`);
    return 0;
  }

  return buffered;
}

/**
 * Calculates cargo insurance using the standard ICC 110% CIF formula:
 *   Insurance = (CFR * 1.1 * r) / (1 - 1.1 * r)
 * Guarantees self-consistency: Insurance === (CFR + Insurance) * 1.1 * r.
 * When 1.1 * r >= 1 (rate >= 90.909...%), clamps the rate to 90% and records a warning.
 */
export function calculateCifInsurance(
  cfrValue: number,
  insuranceRatePct: number,
  warnings?: string[],
): number {
  const safeCfr = sanitizeNonNegative(cfrValue, 'CFR value', warnings);
  let effectiveRatePct = sanitizeNonNegative(
    insuranceRatePct,
    'Insurance rate',
    warnings,
  );

  if (safeCfr === 0 || effectiveRatePct === 0) {
    return 0;
  }

  if (ICC_COVERAGE_MULTIPLIER * (effectiveRatePct / 100) >= 1) {
    warnings?.push(
      `Insurance rate (${effectiveRatePct}%) exceeds the ICC 110% ceiling (< 90.91%) and was clamped to ${MAX_INSURANCE_RATE_PCT}%.`,
    );
    effectiveRatePct = MAX_INSURANCE_RATE_PCT;
  }

  const r = effectiveRatePct / 100;
  const insurance =
    (safeCfr * ICC_COVERAGE_MULTIPLIER * r) / (1 - ICC_COVERAGE_MULTIPLIER * r);

  return Number.isFinite(insurance) ? insurance : 0;
}

/**
 * Applies either gross profit margin or cost markup to a total cost figure.
 * - margin: recommendedPrice = totalCost / (1 - p) (clamped at 99.9% if rate >= 100%)
 * - markup: recommendedPrice = totalCost * (1 + p)
 */
export function applyProfit(
  totalCost: number,
  mode: ProfitMode,
  ratePct: number,
  warnings?: string[],
): { recommendedPrice: number; netProfit: number; grossMarginPct: number } {
  const safeCost = sanitizeNonNegative(totalCost, 'Total cost', warnings);
  let effectiveRatePct = sanitizeNonNegative(ratePct, 'Profit rate', warnings);

  let recommendedPrice: number;
  if (mode === 'margin') {
    if (effectiveRatePct >= 100) {
      warnings?.push(
        `Profit margin (${effectiveRatePct}%) must be less than 100% and was clamped to ${MAX_MARGIN_RATE_PCT}%.`,
      );
      effectiveRatePct = MAX_MARGIN_RATE_PCT;
    }
    const p = effectiveRatePct / 100;
    recommendedPrice = safeCost / (1 - p);
  } else {
    const p = effectiveRatePct / 100;
    recommendedPrice = safeCost * (1 + p);
  }

  if (!Number.isFinite(recommendedPrice)) {
    warnings?.push('Recommended price calculation overflowed and was set to 0.');
    return { recommendedPrice: 0, netProfit: 0, grossMarginPct: 0 };
  }

  const netProfit = recommendedPrice - safeCost;
  const grossMarginPct =
    recommendedPrice > 0 ? (netProfit / recommendedPrice) * 100 : 0;

  return { recommendedPrice, netProfit, grossMarginPct };
}

function buildBreakdown(
  incoterm: Incoterm,
  totalCost: number,
  totalUnits: number,
  mode: ProfitMode,
  ratePct: number,
  costComponents: Omit<IncotermCostComponents, 'netProfit'>,
  warnings: string[],
): IncotermBreakdown {
  const { recommendedPrice, netProfit, grossMarginPct } = applyProfit(
    totalCost,
    mode,
    ratePct,
    warnings,
  );

  return {
    incoterm,
    totalCost,
    unitLandedCost: totalUnits > 0 ? totalCost / totalUnits : 0,
    recommendedPrice,
    unitSellingPrice: totalUnits > 0 ? recommendedPrice / totalUnits : 0,
    netProfit,
    grossMarginPct,
    components: {
      ...costComponents,
      netProfit,
    },
  };
}

function convertMoney(
  money: MoneyAmount,
  label: string,
  settings: CurrencySettings,
  warnings: string[],
): number {
  const safeAmount = sanitizeNonNegative(money.amount, label, warnings);
  if (safeAmount === 0) {
    // Still validate FX rate integrity so invalid rates always warn.
    convertCurrency(0, money.currency, settings, warnings);
    return 0;
  }
  return convertCurrency(safeAmount, money.currency, settings, warnings);
}

/**
 * Computes the complete multi-SKU, multi-currency Incoterms 2020 landed cost
 * waterfall (EXW, FOB, CIF, DDP) preserving full IEEE-754 precision throughout
 * all intermediate steps.
 */
export function calculateQuote(quote: Quote): QuoteCalculationResult {
  const warnings: string[] = [];
  const { currency, logistics, profitMode, profitRatePct } = quote;

  let totalUnits = 0;
  let totalNetWeightKg = 0;
  let totalGrossWeightKg = 0;
  let totalCbm = 0;
  let productBaseCost = 0;

  const convertedProducts = quote.products.map((item, idx) => {
    const label = item.name.trim() || `Product #${idx + 1}`;
    const quantity = sanitizeNonNegative(
      item.quantity,
      `${label} quantity`,
      warnings,
    );
    const unitNetWeightKg = sanitizeNonNegative(
      item.unitNetWeightKg,
      `${label} net weight`,
      warnings,
    );
    const unitGrossWeightKg = sanitizeNonNegative(
      item.unitGrossWeightKg,
      `${label} gross weight`,
      warnings,
    );
    const itemCbm = sanitizeNonNegative(item.totalCbm, `${label} CBM`, warnings);
    const convertedUnitCost = convertMoney(
      item.unitCost,
      `${label} unit cost`,
      currency,
      warnings,
    );

    const convertedTotalCost = quantity * convertedUnitCost;
    const netWeightKg = quantity * unitNetWeightKg;
    const grossWeightKg = quantity * unitGrossWeightKg;

    totalUnits += quantity;
    totalNetWeightKg += netWeightKg;
    totalGrossWeightKg += grossWeightKg;
    totalCbm += itemCbm;
    productBaseCost += convertedTotalCost;

    return {
      item,
      quantity,
      convertedUnitCost,
      convertedTotalCost,
      netWeightKg,
      grossWeightKg,
      totalCbm: itemCbm,
    };
  });

  const exportPackagingCost = convertMoney(
    logistics.exportPackaging,
    'Export packaging',
    currency,
    warnings,
  );
  const inlandFreightOriginCost = convertMoney(
    logistics.inlandFreightOrigin,
    'Origin inland freight',
    currency,
    warnings,
  );
  const exportCustomsCost = convertMoney(
    logistics.exportCustoms,
    'Export customs',
    currency,
    warnings,
  );
  const originThcCost = convertMoney(
    logistics.originTHC,
    'Origin THC',
    currency,
    warnings,
  );
  const mainFreightCost = convertMoney(
    logistics.mainFreight,
    'Main freight',
    currency,
    warnings,
  );
  const destThcCost = convertMoney(
    logistics.destTHC,
    'Destination THC',
    currency,
    warnings,
  );
  const demurrageBufferCost = convertMoney(
    logistics.demurrageBuffer,
    'Demurrage buffer',
    currency,
    warnings,
  );
  const importCustomsCost = convertMoney(
    logistics.importCustoms,
    'Import customs',
    currency,
    warnings,
  );
  const inlandFreightDestCost = convertMoney(
    logistics.inlandFreightDest,
    'Destination inland freight',
    currency,
    warnings,
  );

  const safeDutyPct = sanitizeNonNegative(
    logistics.customsDutyPct,
    'Customs duty rate',
    warnings,
  );
  const safeVatPct = sanitizeNonNegative(
    logistics.importVatPct,
    'Import VAT rate',
    warnings,
  );

  // Full-precision waterfall
  const costEXW = productBaseCost + exportPackagingCost;
  const exportLogisticsCost =
    inlandFreightOriginCost + exportCustomsCost + originThcCost;
  const costFOB = costEXW + exportLogisticsCost;
  const cfrValue = costFOB + mainFreightCost;
  const insuranceCost = calculateCifInsurance(
    cfrValue,
    logistics.insuranceRatePct,
    warnings,
  );
  const cifValue = cfrValue + insuranceCost;
  const customsDutyCost = cifValue * (safeDutyPct / 100);
  const importVatCost = (cifValue + customsDutyCost) * (safeVatPct / 100);
  const destinationCosts =
    destThcCost +
    demurrageBufferCost +
    importCustomsCost +
    inlandFreightDestCost;
  const costDDP = cifValue + destinationCosts + customsDutyCost + importVatCost;

  const totals: QuoteTotals = {
    totalUnits,
    totalNetWeightKg,
    totalGrossWeightKg,
    totalCbm,
    productBaseCost,
    exportPackagingCost,
    exportLogisticsCost,
    mainFreightCost,
    cfrValue,
    insuranceCost,
    cifValue,
    customsDutyCost,
    importVatCost,
    destinationCosts,
    inlandFreightOriginCost,
    exportCustomsCost,
    originThcCost,
    destThcCost,
    demurrageBufferCost,
    importCustomsCost,
    inlandFreightDestCost,
  };

  const incoterms: Record<Incoterm, IncotermBreakdown> = {
    EXW: buildBreakdown(
      'EXW',
      costEXW,
      totalUnits,
      profitMode,
      profitRatePct,
      {
        productBaseCost,
        exportPackaging: exportPackagingCost,
        exportLogistics: 0,
        mainFreight: 0,
        insurance: 0,
        destinationLogistics: 0,
        customsDuty: 0,
        importVat: 0,
      },
      warnings,
    ),
    FOB: buildBreakdown(
      'FOB',
      costFOB,
      totalUnits,
      profitMode,
      profitRatePct,
      {
        productBaseCost,
        exportPackaging: exportPackagingCost,
        exportLogistics: exportLogisticsCost,
        mainFreight: 0,
        insurance: 0,
        destinationLogistics: 0,
        customsDuty: 0,
        importVat: 0,
      },
      warnings,
    ),
    CIF: buildBreakdown(
      'CIF',
      cifValue,
      totalUnits,
      profitMode,
      profitRatePct,
      {
        productBaseCost,
        exportPackaging: exportPackagingCost,
        exportLogistics: exportLogisticsCost,
        mainFreight: mainFreightCost,
        insurance: insuranceCost,
        destinationLogistics: 0,
        customsDuty: 0,
        importVat: 0,
      },
      warnings,
    ),
    DDP: buildBreakdown(
      'DDP',
      costDDP,
      totalUnits,
      profitMode,
      profitRatePct,
      {
        productBaseCost,
        exportPackaging: exportPackagingCost,
        exportLogistics: exportLogisticsCost,
        mainFreight: mainFreightCost,
        insurance: insuranceCost,
        destinationLogistics: destinationCosts,
        customsDuty: customsDutyCost,
        importVat: importVatCost,
      },
      warnings,
    ),
  };

  const lineItems: LineItemCalculation[] = convertedProducts.map((entry) => {
    const costShare =
      productBaseCost > 0 ? entry.convertedTotalCost / productBaseCost : 0;
    const exwTotalSellingPrice = incoterms.EXW.recommendedPrice * costShare;
    const exwUnitSellingPrice =
      entry.quantity > 0 ? exwTotalSellingPrice / entry.quantity : 0;

    return {
      id: entry.item.id,
      name: entry.item.name,
      hsCode: entry.item.hsCode,
      quantity: entry.quantity,
      unit: entry.item.unit,
      convertedUnitCost: entry.convertedUnitCost,
      convertedTotalCost: entry.convertedTotalCost,
      costShare,
      exwUnitSellingPrice,
      exwTotalSellingPrice,
      netWeightKg: entry.netWeightKg,
      grossWeightKg: entry.grossWeightKg,
      totalCbm: entry.totalCbm,
    };
  });

  return {
    quoteCurrency: currency.quoteCurrency,
    totals,
    incoterms,
    lineItems,
    warnings: Array.from(new Set(warnings)),
  };
}
