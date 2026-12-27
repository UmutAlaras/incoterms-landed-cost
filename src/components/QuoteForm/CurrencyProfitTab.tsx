'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Info,
  Lock,
  Percent,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import type {
  Currency,
  CurrencySettings,
  FxRateType,
  ProfitMode,
} from '@/types/trade';
import { CURRENCIES, CURRENCY_SYMBOLS, formatNumber } from '@/lib/format';
import { NumericInput } from './NumericInput';

export interface RatesFeedback {
  tone: 'info' | 'warning';
  message: string;
}

export interface CurrencyProfitTabProps {
  currency: CurrencySettings;
  profitMode: ProfitMode;
  profitRatePct: number;
  isFetchingRates?: boolean;
  ratesFeedback?: RatesFeedback | null;
  onFetchLiveRates?: (rateType: FxRateType) => void;
  onCurrencyChange: (patch: Partial<CurrencySettings>) => void;
  onRateChange: (code: Currency, rate: number) => void;
  onProfitModeChange: (mode: ProfitMode) => void;
  onProfitRateChange: (ratePct: number) => void;
}

const CURRENCY_LABELS: Record<Currency, string> = {
  USD: 'ABD Doları',
  EUR: 'Euro',
  TRY: 'Türk Lirası',
  GBP: 'İngiliz Sterlini',
};

const DISPLAY_ORDER: Currency[] = ['EUR', 'USD', 'TRY', 'GBP'];

function formatFetchedAtTr(isoString?: string): string {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '-';
  }
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function CurrencyProfitTab({
  currency,
  profitMode,
  profitRatePct,
  isFetchingRates = false,
  ratesFeedback = null,
  onFetchLiveRates,
  onCurrencyChange,
  onRateChange,
  onProfitModeChange,
  onProfitRateChange,
}: CurrencyProfitTabProps) {
  const [selectedRateType, setSelectedRateType] = useState<FxRateType>(
    () => currency.rateType ?? 'selling',
  );

  const safeRatePct = Number.isFinite(profitRatePct)
    ? Math.max(profitRatePct, 0)
    : 0;
  const isMarginClamped = profitMode === 'margin' && safeRatePct >= 100;

  const effectiveMarginExample =
    profitMode === 'margin'
      ? isMarginClamped
        ? 99.9
        : safeRatePct
      : (safeRatePct / (100 + safeRatePct)) * 100;

  const effectiveMarkupExample =
    profitMode === 'markup'
      ? safeRatePct
      : (effectiveMarginExample / (100 - effectiveMarginExample)) * 100;

  const effectiveRateTypeLabel =
    currency.rateType === 'buying' ? 'TCMB Döviz Alış' : 'TCMB Döviz Satış';

  return (
    <div className="space-y-4">
      {/* Quote Currency Selector */}
      <section
        aria-labelledby="section-quote-currency"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="mb-3 flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-blue-700 text-white">
            <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div>
            <h3
              id="section-quote-currency"
              className="text-xs font-bold text-slate-900 sm:text-sm"
            >
              Teklif Para Birimi
            </h3>
            <p className="text-[11px] text-slate-500">
              Tüm matris, grafik ve Proforma Invoice çıktısı bu birimde sunulur.
            </p>
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Teklif para birimi"
          className="grid grid-cols-4 gap-2"
        >
          {DISPLAY_ORDER.map((code) => {
            const selected = currency.quoteCurrency === code;
            return (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onCurrencyChange({ quoteCurrency: code })}
                className={`flex flex-col items-center justify-center rounded-xl border px-3 py-2.5 text-center transition-all cursor-pointer ${
                  selected
                    ? 'border-blue-600 bg-blue-700 text-white shadow-xs'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white'
                }`}
              >
                <span className="text-base font-bold leading-none">
                  {CURRENCY_SYMBOLS[code]}
                </span>
                <span className="mt-1 text-xs font-bold tracking-wide">
                  {code}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* FX Rates Table */}
      <section
        aria-labelledby="section-fx-rates"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h3
              id="section-fx-rates"
              className="text-xs font-bold text-slate-900 sm:text-sm"
            >
              Döviz Kurları (1 USD = ?)
            </h3>
            <p className="text-[11px] text-slate-500">
              Çapraz kurlar bu referans tablo üzerinden anlık hesaplanır.
            </p>
          </div>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
            Baz: USD
          </span>
        </div>

        {/* Live FX sync toolbar */}
        {onFetchLiveRates && (
          <div className="mb-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/80 p-2">
              <div
                role="radiogroup"
                aria-label="TCMB kur tipi"
                className="inline-flex rounded-md border border-slate-200 bg-white p-0.5"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedRateType === 'selling'}
                  onClick={() => setSelectedRateType('selling')}
                  className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    selectedRateType === 'selling'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Satış
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedRateType === 'buying'}
                  onClick={() => setSelectedRateType('buying')}
                  className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    selectedRateType === 'buying'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Alış
                </button>
              </div>

              <button
                type="button"
                onClick={() => onFetchLiveRates(selectedRateType)}
                disabled={isFetchingRates}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isFetchingRates ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {isFetchingRates ? 'Çekiliyor...' : 'TCMB Kurlarını Çek'}
                </span>
              </button>
            </div>

            {currency.rateSource && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                {currency.rateSource === 'tcmb' && (
                  <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                    {effectiveRateTypeLabel}
                  </span>
                )}
                {currency.rateSource === 'frankfurter' && (
                  <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 font-semibold text-blue-800">
                    ECB / Frankfurter
                  </span>
                )}
                {currency.rateSource === 'manual' && (
                  <span className="inline-flex items-center rounded-full bg-slate-200 px-2 py-0.5 font-semibold text-slate-700">
                    Manuel kur
                  </span>
                )}
                {currency.rateSource !== 'manual' &&
                  currency.ratesEffectiveDate && (
                    <span className="tabular-nums">
                      Tarih: {currency.ratesEffectiveDate}
                    </span>
                  )}
                {currency.rateSource !== 'manual' &&
                  currency.ratesFetchedAt && (
                    <span className="tabular-nums text-slate-500">
                      • Çekim: {formatFetchedAtTr(currency.ratesFetchedAt)}
                    </span>
                  )}
              </div>
            )}

            {ratesFeedback && (
              <div
                role="status"
                aria-live="polite"
                className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] leading-snug ${
                  ratesFeedback.tone === 'warning'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-blue-200 bg-blue-50 text-blue-900'
                }`}
              >
                {ratesFeedback.tone === 'warning' ? (
                  <AlertTriangle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600"
                    aria-hidden="true"
                  />
                ) : (
                  <Info
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600"
                    aria-hidden="true"
                  />
                )}
                <span>{ratesFeedback.message}</span>
              </div>
            )}
          </div>
        )}

        <div className="overflow-hidden rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th scope="col" className="px-3 py-2">
                  Para Birimi
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  1 USD Karşılığı
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {CURRENCIES.map((code) => {
                const isUsd = code === 'USD';
                const isQuote = code === currency.quoteCurrency;
                const inputId = `fx-rate-${code.toLowerCase()}`;

                return (
                  <tr
                    key={code}
                    className={isQuote ? 'bg-blue-50/40' : undefined}
                  >
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-700">
                          {CURRENCY_SYMBOLS[code]}
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5">
                            {isUsd ? (
                              <span className="font-bold text-slate-900">
                                {code}
                              </span>
                            ) : (
                              <label
                                htmlFor={inputId}
                                className="font-bold text-slate-900"
                              >
                                {code}
                              </label>
                            )}
                            {isQuote && (
                              <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                                Teklif
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {CURRENCY_LABELS[code]}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {isUsd ? (
                        <div className="inline-flex items-center justify-end gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
                          <Lock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                          <span className="tabular-nums">1.0000</span>
                          <span className="text-[10px] font-medium text-slate-500">
                            (Sabit)
                          </span>
                        </div>
                      ) : (
                        <NumericInput
                          id={inputId}
                          value={currency.ratesToUsd[code]}
                          onValueChange={(rate) => onRateChange(code, rate)}
                          min={0.0001}
                          preserveOnEmptyBlur
                          placeholder="0.0000"
                          className="w-28 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-right text-sm font-semibold text-slate-900 shadow-xs hover:border-slate-300 focus:border-blue-600 focus:outline-none"
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* FX Risk Buffer */}
        <div className="mt-4 rounded-lg border border-amber-200/80 bg-amber-50/40 p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <label
                htmlFor="fx-risk-buffer"
                className="flex items-center gap-1.5 text-xs font-bold text-slate-900"
              >
                <Percent className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                <span>Kur Riski Tamponu (%)</span>
              </label>
              <p className="text-[11px] text-slate-600">
                Yalnızca teklif para biriminden farklı maliyet kalemlerine uygulanır.
              </p>
            </div>
            <div className="flex w-32 shrink-0 rounded-lg border border-slate-200 bg-white shadow-xs focus-within:border-blue-600">
              <NumericInput
                id="fx-risk-buffer"
                value={currency.fxRiskBufferPct}
                onValueChange={(fxRiskBufferPct) =>
                  onCurrencyChange({ fxRiskBufferPct })
                }
                min={0}
                className="w-full min-w-0 rounded-l-lg bg-transparent px-3 py-1.5 text-right text-sm font-semibold text-slate-900 focus:outline-none"
              />
              <span className="inline-flex items-center rounded-r-lg border-l border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-600">
                %
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Profit Mode & Rate */}
      <section
        aria-labelledby="section-profit-mode"
        className="rounded-xl border border-emerald-200/80 bg-emerald-50/20 p-4 shadow-xs"
      >
        <div className="mb-3 flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-emerald-600 text-white">
            <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div>
            <h3
              id="section-profit-mode"
              className="text-xs font-bold text-slate-900 sm:text-sm"
            >
              Kâr Marjı Modu &amp; Oranı
            </h3>
            <p className="text-[11px] text-slate-500">
              Tüm Incoterms kırılımları için önerilen satış fiyatını belirler.
            </p>
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Kâr Marjı Modu"
          className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-1"
        >
          <button
            type="button"
            role="radio"
            aria-checked={profitMode === 'margin'}
            onClick={() => onProfitModeChange('margin')}
            className={`rounded-md px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
              profitMode === 'margin'
                ? 'bg-white text-emerald-800 shadow-xs ring-1 ring-emerald-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hedef Kâr Marjı (%)
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={profitMode === 'markup'}
            onClick={() => onProfitModeChange('markup')}
            className={`rounded-md px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
              profitMode === 'markup'
                ? 'bg-white text-emerald-800 shadow-xs ring-1 ring-emerald-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Markup (%)
          </button>
        </div>

        <div className="mt-3 space-y-1">
          <label
            htmlFor="profit-rate-input"
            className="block text-xs font-semibold text-slate-700"
          >
            {profitMode === 'margin'
              ? 'Hedef Brüt Kâr Marjı (%)'
              : 'Maliyet Üzeri Eklenecek Markup (%)'}
          </label>
          <div className="flex rounded-lg border border-slate-200 bg-white shadow-xs transition-colors focus-within:border-emerald-600 focus-within:ring-1 focus-within:ring-emerald-600/20">
            <NumericInput
              id="profit-rate-input"
              value={profitRatePct}
              onValueChange={onProfitRateChange}
              min={0}
              max={profitMode === 'margin' ? 99.9 : undefined}
              placeholder="18"
              className="w-full min-w-0 rounded-l-lg bg-transparent px-3 py-2 text-sm font-bold text-slate-900 focus:outline-none"
            />
            <span className="inline-flex items-center rounded-r-lg border-l border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-600">
              %
            </span>
          </div>
        </div>

        {/* Formula Preview */}
        <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-[11px] leading-relaxed text-slate-600">
          {profitMode === 'margin' ? (
            <>
              <p className="font-semibold text-slate-800">
                Formül: Satış = Maliyet ÷ (1 − Marj)
              </p>
              <p className="tabular-nums mt-0.5">
                %{formatNumber(effectiveMarginExample, 2)} brüt marj
                {isMarginClamped && (
                  <span className="font-semibold text-amber-700">
                    {' '}
                    (maks. %99.90 ile sınırlandırıldı)
                  </span>
                )}
                , yaklaşık{' '}
                <strong className="text-emerald-700">
                  %{formatNumber(effectiveMarkupExample, 2)}
                </strong>{' '}
                maliyet üzeri markup anlamına gelir.
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold text-slate-800">
                Formül: Satış = Maliyet × (1 + Markup)
              </p>
              <p className="tabular-nums mt-0.5">
                %{formatNumber(safeRatePct, 2)} markup, satış fiyatı üzerinde{' '}
                <strong className="text-emerald-700">
                  %{formatNumber(effectiveMarginExample, 2)}
                </strong>{' '}
                brüt kâr marjına karşılık gelir.
              </p>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
