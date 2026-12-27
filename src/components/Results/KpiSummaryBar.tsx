'use client';

import { Boxes, Container, Scale, TrendingUp } from 'lucide-react';
import type { Incoterm, QuoteCalculationResult } from '@/types/trade';
import {
  formatMoney,
  formatNumber,
  formatPercent,
  getUnitSummary,
  UNIT_LABELS,
} from '@/lib/format';

export interface KpiSummaryBarProps {
  result: QuoteCalculationResult;
  selectedIncoterm: Incoterm;
}

export function KpiSummaryBar({
  result,
  selectedIncoterm,
}: KpiSummaryBarProps) {
  const { totals, quoteCurrency } = result;
  const active = result.incoterms[selectedIncoterm];
  const { hasMixedUnits, singleUnit } = getUnitSummary(result.lineItems);
  const totalUnitDecimals = Number.isInteger(totals.totalUnits) ? 0 : 2;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {/* 1. Toplam Miktar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-500">
            Toplam Miktar
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            <Boxes className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
        <p className="tabular-nums mt-2 text-xl font-bold tracking-tight text-slate-900">
          {formatNumber(totals.totalUnits, totalUnitDecimals)}
          {singleUnit && (
            <span className="ml-1 text-xs font-semibold text-slate-500">
              {UNIT_LABELS[singleUnit]}
            </span>
          )}
        </p>
        <p className="tabular-nums mt-0.5 text-[11px] font-medium text-slate-500">
          {hasMixedUnits
            ? `${result.lineItems.length} farklı ürün kalemi • karma birim`
            : `${result.lineItems.length} farklı ürün kalemi (SKU)`}
        </p>
      </div>

      {/* 2. Net / Brüt Ağırlık */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-500">
            Net / Brüt Ağırlık
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            <Scale className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
        <p className="tabular-nums mt-2 text-xl font-bold tracking-tight text-slate-900">
          {formatNumber(totals.totalGrossWeightKg, 1)}{' '}
          <span className="text-xs font-semibold text-slate-500">kg</span>
        </p>
        <p className="tabular-nums mt-0.5 text-[11px] font-medium text-slate-500">
          Net: {formatNumber(totals.totalNetWeightKg, 1)} kg
        </p>
      </div>

      {/* 3. Toplam Hacim (CBM) */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-500">
            Toplam Hacim (CBM)
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            <Container className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
        <p className="tabular-nums mt-2 text-xl font-bold tracking-tight text-slate-900">
          {formatNumber(totals.totalCbm, 2)}{' '}
          <span className="text-xs font-semibold text-slate-500">m³</span>
        </p>
        <p className="tabular-nums mt-0.5 text-[11px] font-medium text-slate-500">
          Sevkiyat hacim toplamı
        </p>
      </div>

      {/* 4. Seçili Incoterm Satış & Net Kâr */}
      <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50/80 to-white p-4 shadow-xs ring-1 ring-blue-100">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900">
            <span>{selectedIncoterm} Satış Fiyatı</span>
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
        <p className="tabular-nums mt-2 text-xl font-bold tracking-tight text-slate-900">
          {formatMoney(active.recommendedPrice, quoteCurrency)}
        </p>
        <p className="tabular-nums mt-0.5 text-[11px] font-bold text-emerald-700">
          Kâr: {formatMoney(active.netProfit, quoteCurrency)} (
          {formatPercent(active.grossMarginPct, 1)})
        </p>
      </div>
    </div>
  );
}
