import type { Currency, Incoterm, ProductUnit, Quote } from '@/types/trade';
import { roundCurrency } from './trade-calculator';

export const CURRENCY_SYMBOLS: Record<Currency, string> = {
  USD: '$',
  EUR: '€',
  TRY: '₺',
  GBP: '£',
};

export const CURRENCIES: Currency[] = ['USD', 'EUR', 'TRY', 'GBP'];

export const INCOTERMS: Incoterm[] = ['EXW', 'FOB', 'CIF', 'DDP'];

export const INCOTERM_META: Record<
  Incoterm,
  { short: string; fullName: string; riskNote: string }
> = {
  EXW: {
    short: 'Ex Works',
    fullName: 'Ex Works (Fabrika Teslim)',
    riskNote:
      'Seller delivers goods packed at their premises. Buyer bears all export, freight, insurance, and import risks and costs.',
  },
  FOB: {
    short: 'Free On Board',
    fullName: 'Free On Board (Gemi Bordasında Teslim)',
    riskNote:
      'Seller handles export clearance and loading onto the vessel at the port of loading. Risk transfers once on board.',
  },
  CIF: {
    short: 'Cost, Insurance & Freight',
    fullName: 'Cost, Insurance and Freight (Mal Bedeli, Sigorta ve Navlun)',
    riskNote:
      'Seller pays main freight and minimum ICC cargo insurance (110% of CIF value) to the destination port. Risk transfers on board at origin.',
  },
  DDP: {
    short: 'Delivered Duty Paid',
    fullName: 'Delivered Duty Paid (Gümrük Vergileri Ödenmiş Teslim)',
    riskNote:
      'Seller bears all costs and risks until delivery at destination, including customs duties, import VAT, and inland haulage.',
  },
};

export const UNIT_LABELS: Record<ProductUnit, string> = {
  pcs: 'Pcs',
  kg: 'kg',
  set: 'Set',
  box: 'Box',
  meter: 'm',
  pallet: 'Pallet',
};

export function formatNumber(value: number, decimals = 2): string {
  const safeDecimals =
    Number.isFinite(decimals) && decimals >= 0 ? Math.trunc(decimals) : 0;
  const rounded = roundCurrency(value, safeDecimals);
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: safeDecimals,
    maximumFractionDigits: safeDecimals,
  }).format(rounded);
}

export function formatMoney(
  amount: number,
  currency: Currency,
  decimals = 2,
): string {
  const symbol = CURRENCY_SYMBOLS[currency];
  const rounded = roundCurrency(amount, decimals);
  const absFormatted = formatNumber(Math.abs(rounded), decimals);
  return rounded < 0 ? `-${symbol}${absFormatted}` : `${symbol}${absFormatted}`;
}

/**
 * ASCII-safe currency formatter (e.g. "EUR 12,450.00") suitable for PDF export.
 */
export function formatMoneyIso(
  amount: number,
  currency: Currency,
  decimals = 2,
): string {
  const rounded = roundCurrency(amount, decimals);
  const absFormatted = formatNumber(Math.abs(rounded), decimals);
  return rounded < 0
    ? `-${currency} ${absFormatted}`
    : `${currency} ${absFormatted}`;
}

export function formatPercent(value: number, decimals = 2): string {
  return `${formatNumber(value, decimals)}%`;
}

export function getIncotermLocation(quote: Quote, incoterm: Incoterm): string {
  switch (incoterm) {
    case 'EXW': {
      const parts = [quote.exporter.city, quote.exporter.country]
        .map((part) => part.trim())
        .filter(Boolean);
      return parts.join(', ');
    }
    case 'FOB':
      return quote.terms.portOfLoading.trim();
    case 'CIF':
      return quote.terms.portOfDischarge.trim();
    case 'DDP': {
      const parts = [quote.consignee.city, quote.consignee.country]
        .map((part) => part.trim())
        .filter(Boolean);
      return parts.join(', ') || quote.terms.portOfDischarge.trim();
    }
  }
}

export function getUnitSummary(
  items: ReadonlyArray<{ unit: ProductUnit; quantity: number }>,
): { hasMixedUnits: boolean; singleUnit: ProductUnit | null } {
  const positiveItems = items.filter(
    (item) => Number.isFinite(item.quantity) && item.quantity > 0,
  );
  const relevant = positiveItems.length > 0 ? positiveItems : items;
  const units = new Set<ProductUnit>(relevant.map((item) => item.unit));

  return {
    hasMixedUnits: units.size > 1,
    singleUnit: units.size === 1 ? Array.from(units)[0] : null,
  };
}
