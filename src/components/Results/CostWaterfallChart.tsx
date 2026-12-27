'use client';

import { useSyncExternalStore } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Currency, QuoteCalculationResult } from '@/types/trade';
import { CURRENCY_SYMBOLS, formatMoney, INCOTERMS } from '@/lib/format';

export interface CostWaterfallChartProps {
  result: QuoteCalculationResult;
}

const SEGMENTS = [
  { key: 'productAndPack', name: 'Ürün & Paketleme', color: '#0F172A' },
  { key: 'exportLogistics', name: 'Çıkış Lojistiği', color: '#334155' },
  { key: 'mainFreight', name: 'Ana Navlun', color: '#2563EB' },
  { key: 'insurance', name: 'Sigorta %110', color: '#0EA5E9' },
  { key: 'destinationLogistics', name: 'Varış Lojistiği', color: '#7C3AED' },
  { key: 'customsDuty', name: 'Gümrük Vergisi', color: '#F59E0B' },
  { key: 'importVat', name: 'İthalat KDV', color: '#EA580C' },
  { key: 'netProfit', name: 'Net Kâr', color: '#059669' },
] as const;

const emptySubscribe = () => () => {};

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
  }>;
  currency: Currency;
}

function ChartTooltip({ active, label, payload, currency }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const nonZero = payload.filter((entry) => (entry.value ?? 0) > 0);
  const total = nonZero.reduce((sum, entry) => sum + (entry.value ?? 0), 0);

  return (
    <div className="min-w-[230px] rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
      <p className="mb-2 border-b border-slate-100 pb-1.5 text-xs font-extrabold text-slate-900">
        {label} — Maliyet &amp; Kâr Dağılımı
      </p>
      <ul className="space-y-1">
        {nonZero.map((entry) => (
          <li
            key={entry.name}
            className="flex items-center justify-between gap-4 text-[11px]"
          >
            <span className="flex items-center gap-1.5 text-slate-600">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-xs"
                style={{ backgroundColor: entry.color }}
                aria-hidden="true"
              />
              <span>{entry.name}</span>
            </span>
            <span className="tabular-nums font-semibold text-slate-900">
              {formatMoney(entry.value ?? 0, currency)}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-1.5 text-xs font-bold text-slate-900">
        <span>Satış Fiyatı</span>
        <span className="tabular-nums text-blue-800">
          {formatMoney(total, currency)}
        </span>
      </div>
    </div>
  );
}

export function CostWaterfallChart({ result }: CostWaterfallChartProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const { quoteCurrency, incoterms } = result;
  const symbol = CURRENCY_SYMBOLS[quoteCurrency];

  const data = INCOTERMS.map((term) => {
    const c = incoterms[term].components;
    return {
      name: term,
      productAndPack: c.productBaseCost + c.exportPackaging,
      exportLogistics: c.exportLogistics,
      mainFreight: c.mainFreight,
      insurance: c.insurance,
      destinationLogistics: c.destinationLogistics,
      customsDuty: c.customsDuty,
      importVat: c.importVat,
      netProfit: c.netProfit,
    };
  });

  const formatYAxis = (value: number): string => {
    if (value >= 1_000_000) {
      return `${symbol}${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
    }
    if (value >= 10_000) {
      return `${symbol}${(value / 1_000).toFixed(0)}k`;
    }
    if (value >= 1_000) {
      return `${symbol}${(value / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
    }
    return `${symbol}${value}`;
  };

  return (
    <section
      aria-labelledby="cost-waterfall-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="cost-waterfall-heading"
            className="text-base font-bold text-slate-900"
          >
            Incoterms Maliyet &amp; Kâr Şelalesi (Stacked)
          </h2>
          <p className="text-xs text-slate-500">
            EXW&apos;den DDP&apos;ye kümülatif maliyet katmanları ve önerilen satış kârı ({quoteCurrency})
          </p>
        </div>
      </div>

      <div className="h-80 w-full">
        {isClient ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 8, right: 12, left: 4, bottom: 4 }}
              barCategoryGap="24%"
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#E2E8F0"
              />
              <XAxis
                dataKey="name"
                tick={{ fill: '#0F172A', fontSize: 12, fontWeight: 700 }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={formatYAxis}
                tick={{ fill: '#64748B', fontSize: 11, fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
                width={64}
              />
              <Tooltip
                cursor={{ fill: '#F1F5F9', opacity: 0.7 }}
                content={<ChartTooltip currency={quoteCurrency} />}
              />
              <Legend
                iconType="square"
                iconSize={10}
                wrapperStyle={{ fontSize: 11, paddingTop: 12 }}
              />
              {SEGMENTS.map((seg, idx) => (
                <Bar
                  key={seg.key}
                  dataKey={seg.key}
                  name={seg.name}
                  stackId="total"
                  fill={seg.color}
                  radius={
                    idx === SEGMENTS.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]
                  }
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full w-full items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs font-medium text-slate-400">
            Grafik yükleniyor...
          </div>
        )}
      </div>
    </section>
  );
}
