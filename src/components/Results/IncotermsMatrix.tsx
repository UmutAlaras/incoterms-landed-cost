'use client';

import { CheckCircle2, ClipboardList, Download, FileDown, Globe, Loader2, Receipt } from 'lucide-react';
import type {
  Incoterm,
  PdfLanguage,
  QuoteCalculationResult,
  TradeDocumentType,
  TransportMode,
} from '@/types/trade';
import {
  formatMoney,
  formatPercent,
  getUnitSummary,
  INCOTERMS,
  INCOTERM_META,
} from '@/lib/format';
import { PDF_LANGUAGES } from '@/lib/pdf-i18n';

export interface IncotermsMatrixProps {
  result: QuoteCalculationResult;
  selectedIncoterm: Incoterm;
  transportMode?: TransportMode;
  pdfLanguage: PdfLanguage;
  isExportingPdf?: boolean;
  onPdfLanguageChange: (lang: PdfLanguage) => void;
  onSelectIncoterm: (incoterm: Incoterm) => void;
  onDownloadPdf: (incoterm: Incoterm, docType?: TradeDocumentType) => void;
}

export function IncotermsMatrix({
  result,
  selectedIncoterm,
  transportMode,
  pdfLanguage,
  isExportingPdf = false,
  onPdfLanguageChange,
  onSelectIncoterm,
  onDownloadPdf,
}: IncotermsMatrixProps) {
  const { quoteCurrency, incoterms } = result;
  const { hasMixedUnits } = getUnitSummary(result.lineItems);

  function renderCellClass(term: Incoterm, extra = ''): string {
    const isSelected = term === selectedIncoterm;
    return `px-3 py-2.5 text-right tabular-nums transition-colors ${
      isSelected ? 'bg-blue-50/70' : ''
    } ${extra}`;
  }

  return (
    <section
      aria-labelledby="incoterms-matrix-heading"
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
        <div>
          <h2
            id="incoterms-matrix-heading"
            className="text-base font-bold text-slate-900"
          >
            Incoterms 2020 Maliyet &amp; Fiyat Karşılaştırma Matrisi
          </h2>
          <p className="text-xs text-slate-500">
            Proforma Invoice oluşturmak veya detayları vurgulamak için bir sütun başlığına tıklayın.
          </p>
        </div>
        <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700">
          Para Birimi: {quoteCurrency}
        </span>
      </div>

      {/* Responsive Matrix Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              <th
                scope="col"
                className="w-[240px] px-5 py-3 text-left text-xs font-bold uppercase tracking-wider text-slate-500"
              >
                Maliyet / Kâr Kalemi
              </th>
              {INCOTERMS.map((term) => {
                const isSelected = term === selectedIncoterm;
                return (
                  <th
                    key={term}
                    scope="col"
                    className={`px-3 py-2.5 text-right align-top transition-colors ${
                      isSelected
                        ? 'bg-blue-50 ring-1 ring-inset ring-blue-300'
                        : 'hover:bg-slate-100/80'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectIncoterm(term)}
                      aria-pressed={isSelected}
                      className="flex w-full flex-col items-end gap-0.5 text-right cursor-pointer focus-visible:outline-blue-600"
                    >
                      <span className="flex items-center gap-1.5">
                        {isSelected && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-blue-700 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                            <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                            Seçili
                          </span>
                        )}
                        <span
                          className={`text-sm font-extrabold tracking-tight ${
                            isSelected ? 'text-blue-900' : 'text-slate-900'
                          }`}
                        >
                          {term}
                        </span>
                      </span>
                      <span className="text-[10px] font-medium text-slate-500">
                        {INCOTERM_META[term].short}
                      </span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-xs sm:text-[13px]">
            {/* Key summary rows */}
            <tr>
              <th
                scope="row"
                className="px-5 py-2.5 text-left font-semibold text-slate-700"
              >
                Toplam Maliyet
              </th>
              {INCOTERMS.map((term) => (
                <td
                  key={term}
                  className={renderCellClass(term, 'font-semibold text-slate-800')}
                >
                  {formatMoney(incoterms[term].totalCost, quoteCurrency)}
                </td>
              ))}
            </tr>

            <tr>
              <th
                scope="row"
                className="px-5 py-2.5 text-left font-medium text-slate-600"
              >
                Birim Landed Cost
                {hasMixedUnits && (
                  <span className="ml-1 text-[10px] font-normal text-slate-400">
                    (karma ort.)
                  </span>
                )}
              </th>
              {INCOTERMS.map((term) => (
                <td
                  key={term}
                  className={renderCellClass(term, 'text-slate-600')}
                >
                  {formatMoney(incoterms[term].unitLandedCost, quoteCurrency)}
                </td>
              ))}
            </tr>

            <tr className="border-t-2 border-slate-200 bg-slate-50/70">
              <th
                scope="row"
                className="px-5 py-3 text-left text-sm font-bold text-slate-900"
              >
                Önerilen Satış Fiyatı
              </th>
              {INCOTERMS.map((term) => {
                const isSelected = term === selectedIncoterm;
                return (
                  <td
                    key={term}
                    className={`tabular-nums px-3 py-3 text-right text-sm font-extrabold ${
                      isSelected
                        ? 'bg-blue-100/80 text-blue-950'
                        : 'text-slate-900'
                    }`}
                  >
                    {formatMoney(incoterms[term].recommendedPrice, quoteCurrency)}
                  </td>
                );
              })}
            </tr>

            <tr>
              <th
                scope="row"
                className="px-5 py-2.5 text-left font-medium text-slate-600"
              >
                Birim Satış Fiyatı
                {hasMixedUnits && (
                  <span className="ml-1 text-[10px] font-normal text-slate-400">
                    (karma ort.)
                  </span>
                )}
              </th>
              {INCOTERMS.map((term) => (
                <td
                  key={term}
                  className={renderCellClass(term, 'font-medium text-slate-700')}
                >
                  {formatMoney(incoterms[term].unitSellingPrice, quoteCurrency)}
                </td>
              ))}
            </tr>

            <tr className="bg-emerald-50/30">
              <th
                scope="row"
                className="px-5 py-2.5 text-left font-bold text-emerald-800"
              >
                Net Kâr
              </th>
              {INCOTERMS.map((term) => (
                <td
                  key={term}
                  className={`tabular-nums px-3 py-2.5 text-right font-bold text-emerald-700 ${
                    term === selectedIncoterm ? 'bg-emerald-100/50' : ''
                  }`}
                >
                  {formatMoney(incoterms[term].netProfit, quoteCurrency)}
                </td>
              ))}
            </tr>

            <tr>
              <th
                scope="row"
                className="px-5 py-2.5 text-left font-medium text-slate-600"
              >
                Brüt Kâr Marjı (%)
              </th>
              {INCOTERMS.map((term) => (
                <td
                  key={term}
                  className={renderCellClass(term, 'font-semibold text-emerald-700')}
                >
                  {formatPercent(incoterms[term].grossMarginPct, 2)}
                </td>
              ))}
            </tr>

            {/* Divider for waterfall breakdown */}
            <tr className="bg-slate-100/80">
              <td
                colSpan={5}
                className="px-5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500"
              >
                Maliyet Kırılımı (Cost Waterfall)
              </td>
            </tr>

            <tr>
              <th
                scope="row"
                className="px-5 py-2 text-left text-xs font-medium text-slate-600"
              >
                Ürün + Paketleme
              </th>
              {INCOTERMS.map((term) => {
                const c = incoterms[term].components;
                return (
                  <td
                    key={term}
                    className={renderCellClass(term, 'text-xs text-slate-700')}
                  >
                    {formatMoney(
                      c.productBaseCost + c.exportPackaging,
                      quoteCurrency,
                    )}
                  </td>
                );
              })}
            </tr>

            <tr>
              <th
                scope="row"
                className="px-5 py-2 text-left text-xs font-medium text-slate-600"
              >
                Çıkış Lojistiği
              </th>
              {INCOTERMS.map((term) => {
                const val = incoterms[term].components.exportLogistics;
                return (
                  <td
                    key={term}
                    className={renderCellClass(
                      term,
                      `text-xs ${val > 0 ? 'text-slate-700' : 'text-slate-300'}`,
                    )}
                  >
                    {val > 0 ? formatMoney(val, quoteCurrency) : '—'}
                  </td>
                );
              })}
            </tr>

            <tr>
              <th
                scope="row"
                className="px-5 py-2 text-left text-xs font-medium text-slate-600"
              >
                Ana Navlun
              </th>
              {INCOTERMS.map((term) => {
                const val = incoterms[term].components.mainFreight;
                return (
                  <td
                    key={term}
                    className={renderCellClass(
                      term,
                      `text-xs ${val > 0 ? 'text-slate-700' : 'text-slate-300'}`,
                    )}
                  >
                    {val > 0 ? formatMoney(val, quoteCurrency) : '—'}
                  </td>
                );
              })}
            </tr>

            <tr>
              <th
                scope="row"
                className="px-5 py-2 text-left text-xs font-medium text-slate-600"
              >
                %110 Sigorta (ICC)
              </th>
              {INCOTERMS.map((term) => {
                const val = incoterms[term].components.insurance;
                return (
                  <td
                    key={term}
                    className={renderCellClass(
                      term,
                      `text-xs ${val > 0 ? 'text-slate-700' : 'text-slate-300'}`,
                    )}
                  >
                    {val > 0 ? formatMoney(val, quoteCurrency) : '—'}
                  </td>
                );
              })}
            </tr>

            <tr>
              <th
                scope="row"
                className="px-5 py-2 text-left text-xs font-medium text-slate-600"
              >
                Varış &amp; Vergiler
              </th>
              {INCOTERMS.map((term) => {
                const c = incoterms[term].components;
                const val =
                  c.destinationLogistics + c.customsDuty + c.importVat;
                return (
                  <td
                    key={term}
                    className={renderCellClass(
                      term,
                      `text-xs ${val > 0 ? 'text-amber-800 font-medium' : 'text-slate-300'}`,
                    )}
                  >
                    {val > 0 ? formatMoney(val, quoteCurrency) : '—'}
                  </td>
                );
              })}
            </tr>

            {/* Quick PDF per column */}
            <tr className="border-t border-slate-200 bg-slate-50/50">
              <td className="px-5 py-2.5 text-left text-[11px] font-semibold text-slate-500">
                Hızlı PDF Çıktısı
              </td>
              {INCOTERMS.map((term) => {
                const isSelected = term === selectedIncoterm;
                return (
                  <td
                    key={term}
                    className={`px-3 py-2.5 text-right ${
                      isSelected ? 'bg-blue-50/70' : ''
                    }`}
                  >
                    <button
                      type="button"
                      disabled={isExportingPdf}
                      onClick={() => onDownloadPdf(term)}
                      aria-label={`${term} Proforma Invoice PDF indir (${pdfLanguage.toUpperCase()})`}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                        isSelected
                          ? 'border-blue-300 bg-white text-blue-800 hover:bg-blue-700 hover:text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                      }`}
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      <span>{term}</span>
                    </button>
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Footer Primary Action Bar */}
      <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <p className="text-xs text-slate-600">
            <span className="font-bold text-slate-900">{selectedIncoterm}:</span>{' '}
            {INCOTERM_META[selectedIncoterm].fullName}
          </p>
          {transportMode &&
            transportMode !== 'sea' &&
            (selectedIncoterm === 'FOB' || selectedIncoterm === 'CIF') && (
              <p className="text-[11px] font-medium text-amber-800">
                Not: Hava/kara taşımacılığında Incoterms® 2020 kapsamında{' '}
                {selectedIncoterm === 'FOB' ? 'FCA' : 'CIP'} kullanılması önerilir.
              </p>
            )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="radiogroup"
            aria-label="PDF dili"
            className="inline-flex items-center gap-0.5 rounded-lg border border-slate-300 bg-white p-0.5 shadow-xs"
          >
            <span
              className="inline-flex items-center gap-1 pl-2 pr-1 text-[10px] font-bold uppercase tracking-wider text-slate-500"
              aria-hidden="true"
            >
              <Globe className="h-3 w-3" />
              PDF
            </span>
            {PDF_LANGUAGES.map((lang) => {
              const isActive = lang.code === pdfLanguage;
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  aria-label={`PDF dili ${lang.nativeLabel}`}
                  disabled={isExportingPdf}
                  onClick={() => onPdfLanguageChange(lang.code)}
                  title={`${lang.nativeLabel}${lang.dir === 'rtl' ? ' (RTL)' : ''}`}
                  className={`rounded-md px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                    isActive
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={isExportingPdf}
            onClick={() => onDownloadPdf(selectedIncoterm, 'proforma')}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-blue-800 active:bg-blue-900 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isExportingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Proforma Invoice ({selectedIncoterm})</span>
          </button>

          <button
            type="button"
            disabled={isExportingPdf}
            onClick={() => onDownloadPdf(selectedIncoterm, 'commercial-invoice')}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-slate-800 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Commercial Invoice</span>
          </button>

          <button
            type="button"
            disabled={isExportingPdf}
            onClick={() => onDownloadPdf(selectedIncoterm, 'packing-list')}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-xs transition-colors hover:border-slate-400 hover:bg-slate-100 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Packing List</span>
          </button>
        </div>
      </div>
    </section>
  );
}
