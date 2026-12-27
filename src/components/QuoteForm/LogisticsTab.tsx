'use client';

import {
  Anchor,
  Box,
  Landmark,
  Plane,
  ShieldCheck,
  Ship,
  Truck,
} from 'lucide-react';
import type {
  Currency,
  LogisticsCosts,
  QuoteTotals,
  TransportMode,
} from '@/types/trade';
import { formatMoney } from '@/lib/format';
import { MoneyAmountInput } from './MoneyAmountInput';
import { NumericInput } from './NumericInput';

export interface LogisticsTabProps {
  logistics: LogisticsCosts;
  quoteCurrency: Currency;
  totals: QuoteTotals;
  onChange: (patch: Partial<LogisticsCosts>) => void;
}

const TRANSPORT_OPTIONS: {
  value: TransportMode;
  label: string;
  icon: typeof Ship;
}[] = [
  { value: 'sea', label: 'Deniz', icon: Ship },
  { value: 'air', label: 'Hava', icon: Plane },
  { value: 'road', label: 'Kara', icon: Truck },
];

export function LogisticsTab({
  logistics,
  quoteCurrency,
  totals,
  onChange,
}: LogisticsTabProps) {
  return (
    <div className="space-y-4">
      {/* 1. EXW — İhracat Paketleme / Paletleme */}
      <section
        aria-labelledby="section-exw"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-900 text-white">
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div>
              <h3 id="section-exw" className="text-xs font-bold text-slate-900 sm:text-sm">
                EXW — İhracat Paketleme / Paletleme
              </h3>
            </div>
          </div>
          <span className="tabular-nums rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
            {formatMoney(totals.exportPackagingCost, quoteCurrency)}
          </span>
        </div>

        <MoneyAmountInput
          id="logistics-export-packaging"
          label="İhracat Ambalaj, Sandıklama & ISPM-15 Paletleme"
          value={logistics.exportPackaging}
          onChange={(exportPackaging) => onChange({ exportPackaging })}
        />
      </section>

      {/* 2. FOB — Çıkış Lojistiği */}
      <section
        aria-labelledby="section-fob"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-700 text-white">
              <Anchor className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <h3 id="section-fob" className="text-xs font-bold text-slate-900 sm:text-sm">
              FOB — Çıkış Lojistiği
            </h3>
          </div>
          <span className="tabular-nums rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
            +{formatMoney(totals.exportLogisticsCost, quoteCurrency)}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <MoneyAmountInput
            id="logistics-inland-origin"
            label="İç Nakliye (Fabrika → Liman)"
            value={logistics.inlandFreightOrigin}
            onChange={(inlandFreightOrigin) =>
              onChange({ inlandFreightOrigin })
            }
          />
          <MoneyAmountInput
            id="logistics-export-customs"
            label="İhracat Gümrükleme & Müşavirlik"
            value={logistics.exportCustoms}
            onChange={(exportCustoms) => onChange({ exportCustoms })}
          />
          <div className="sm:col-span-2">
            <MoneyAmountInput
              id="logistics-origin-thc"
              label="Çıkış Liman Masrafı (THC / Ardiye)"
              value={logistics.originTHC}
              onChange={(originTHC) => onChange({ originTHC })}
            />
          </div>
        </div>
      </section>

      {/* 3. CIF — Uluslararası Navlun & Sigorta */}
      <section
        aria-labelledby="section-cif"
        className="rounded-xl border border-blue-200/80 bg-blue-50/20 p-4 shadow-xs"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-blue-700 text-white">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <h3 id="section-cif" className="text-xs font-bold text-slate-900 sm:text-sm">
              CIF — Uluslararası Navlun &amp; Sigorta
            </h3>
          </div>
          <span className="tabular-nums rounded-md bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-900">
            +{formatMoney(totals.mainFreightCost + totals.insuranceCost, quoteCurrency)}
          </span>
        </div>

        <div className="space-y-3">
          {/* Transport mode toggle */}
          <div className="space-y-1">
            <span className="block text-xs font-semibold text-slate-700">
              Taşıma Modu
            </span>
            <div
              role="radiogroup"
              aria-label="Taşıma Modu"
              className="grid grid-cols-3 gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-1"
            >
              {TRANSPORT_OPTIONS.map(({ value, label, icon: Icon }) => {
                const selected = logistics.transportMode === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onChange({ transportMode: value })}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      selected
                        ? 'bg-white text-blue-800 shadow-xs ring-1 ring-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
            {logistics.transportMode !== 'sea' && (
              <p className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-[11px] leading-relaxed text-blue-900">
                Incoterms® 2020 notu: FOB ve CIF yalnızca deniz/iç su yolu
                taşımacılığı kurallarıdır. Hava/kara sevkiyatlarında bu kademeler
                maliyet karşılaştırması için referans olarak gösterilir (ICC
                karşılıkları: FCA ve CIP).
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <MoneyAmountInput
              id="logistics-main-freight"
              label="Ana Navlun (Uluslararası)"
              value={logistics.mainFreight}
              onChange={(mainFreight) => onChange({ mainFreight })}
            />

            <div className="space-y-1">
              <label
                htmlFor="logistics-insurance-rate"
                className="block text-xs font-semibold text-slate-700"
              >
                Nakliyat Sigorta Oranı (%)
              </label>
              <div className="relative flex rounded-lg border border-slate-200 bg-white shadow-xs transition-colors focus-within:border-blue-600 focus-within:ring-1 focus-within:ring-blue-600/20 hover:border-slate-300">
                <NumericInput
                  id="logistics-insurance-rate"
                  value={logistics.insuranceRatePct}
                  onValueChange={(insuranceRatePct) =>
                    onChange({ insuranceRatePct })
                  }
                  min={0}
                  max={90}
                  placeholder="0.30"
                  ariaDescribedBy="insurance-formula-hint"
                  className="w-full min-w-0 rounded-l-lg bg-transparent px-3 py-2 text-sm font-medium text-slate-900 focus:outline-none"
                />
                <span className="inline-flex items-center rounded-r-lg border-l border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-600">
                  %
                </span>
              </div>
              <p
                id="insurance-formula-hint"
                className="tabular-nums text-[11px] text-slate-600"
              >
                ICC %110: (CFR × 1.1 × r) / (1 - 1.1 × r) •{' '}
                <span className="font-semibold text-blue-800">
                  {formatMoney(totals.insuranceCost, quoteCurrency)}
                </span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. DDP — Varış Masrafları & İthalat Vergileri */}
      <section
        aria-labelledby="section-ddp"
        className="rounded-xl border border-amber-200/80 bg-amber-50/20 p-4 shadow-xs"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-amber-600 text-white">
              <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <h3 id="section-ddp" className="text-xs font-bold text-slate-900 sm:text-sm">
              DDP — Varış Masrafları &amp; İthalat Vergileri
            </h3>
          </div>
          <span className="tabular-nums rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
            +
            {formatMoney(
              totals.destinationCosts +
                totals.customsDutyCost +
                totals.importVatCost,
              quoteCurrency,
            )}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <MoneyAmountInput
            id="logistics-dest-thc"
            label="Varış Liman Masrafı (DTHC)"
            value={logistics.destTHC}
            onChange={(destTHC) => onChange({ destTHC })}
          />
          <MoneyAmountInput
            id="logistics-demurrage"
            label="Demuraj / Bekleme Rezervi"
            value={logistics.demurrageBuffer}
            onChange={(demurrageBuffer) => onChange({ demurrageBuffer })}
          />
          <MoneyAmountInput
            id="logistics-import-customs"
            label="İthalat Gümrükleme"
            value={logistics.importCustoms}
            onChange={(importCustoms) => onChange({ importCustoms })}
          />
          <MoneyAmountInput
            id="logistics-inland-dest"
            label="Varış İç Nakliye (Liman → Depo)"
            value={logistics.inlandFreightDest}
            onChange={(inlandFreightDest) => onChange({ inlandFreightDest })}
          />

          <div className="space-y-1">
            <label
              htmlFor="logistics-customs-duty"
              className="block text-xs font-semibold text-slate-700"
            >
              Gümrük Vergisi Oranı (%)
            </label>
            <div className="flex rounded-lg border border-slate-200 bg-white shadow-xs transition-colors focus-within:border-blue-600 focus-within:ring-1 focus-within:ring-blue-600/20 hover:border-slate-300">
              <NumericInput
                id="logistics-customs-duty"
                value={logistics.customsDutyPct}
                onValueChange={(customsDutyPct) => onChange({ customsDutyPct })}
                min={0}
                placeholder="0"
                className="w-full min-w-0 rounded-l-lg bg-transparent px-3 py-2 text-sm font-medium text-slate-900 focus:outline-none"
              />
              <span className="inline-flex items-center rounded-r-lg border-l border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-600">
                %
              </span>
            </div>
            <p className="tabular-nums text-[11px] text-slate-600">
              CIF üzerinden •{' '}
              <span className="font-semibold text-amber-800">
                {formatMoney(totals.customsDutyCost, quoteCurrency)}
              </span>
            </p>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="logistics-import-vat"
              className="block text-xs font-semibold text-slate-700"
            >
              İthalat KDV Oranı (%)
            </label>
            <div className="flex rounded-lg border border-slate-200 bg-white shadow-xs transition-colors focus-within:border-blue-600 focus-within:ring-1 focus-within:ring-blue-600/20 hover:border-slate-300">
              <NumericInput
                id="logistics-import-vat"
                value={logistics.importVatPct}
                onValueChange={(importVatPct) => onChange({ importVatPct })}
                min={0}
                placeholder="0"
                className="w-full min-w-0 rounded-l-lg bg-transparent px-3 py-2 text-sm font-medium text-slate-900 focus:outline-none"
              />
              <span className="inline-flex items-center rounded-r-lg border-l border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-600">
                %
              </span>
            </div>
            <p className="tabular-nums text-[11px] text-slate-600">
              (CIF + Gümrük Vergisi) üzerinden •{' '}
              <span className="font-semibold text-orange-800">
                {formatMoney(totals.importVatCost, quoteCurrency)}
              </span>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
