'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  GitBranch,
  History,
  Plus,
  Upload,
  X,
} from 'lucide-react';
import type { ProfitMode, Quote } from '@/types/trade';
import { formatMoney, formatNumber, formatPercent, INCOTERMS } from '@/lib/format';
import { compareQuoteRevisions, formatRevisionLabel } from '@/lib/quote-diff';

export interface RevisionHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeQuote: Quote;
  revisions: Quote[];
  onCreateRevision: (changeNote: string) => void;
  onLoadRevision: (quote: Quote) => void;
}

function formatProfitMode(mode: ProfitMode): string {
  return mode === 'margin' ? 'Brüt Marj' : 'Markup';
}

function formatDateTr(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function deltaTone(delta: number): string {
  if (delta > 1e-6) return 'text-amber-700';
  if (delta < -1e-6) return 'text-emerald-700';
  return 'text-slate-500';
}

function profitDeltaTone(delta: number): string {
  if (delta > 1e-6) return 'text-emerald-700';
  if (delta < -1e-6) return 'text-red-700';
  return 'text-slate-500';
}

export function RevisionHistoryModal({
  isOpen,
  onClose,
  activeQuote,
  revisions,
  onCreateRevision,
  onLoadRevision,
}: RevisionHistoryModalProps) {
  const [changeNote, setChangeNote] = useState('');
  const [baseId, setBaseId] = useState<string>('');
  const [targetId, setTargetId] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const effectiveBaseId = useMemo(() => {
    if (revisions.some((r) => r.id === baseId)) return baseId;
    return revisions.length >= 2 ? revisions[revisions.length - 2].id : '';
  }, [baseId, revisions]);

  const effectiveTargetId = useMemo(() => {
    if (revisions.some((r) => r.id === targetId)) return targetId;
    return revisions.length >= 2 ? revisions[revisions.length - 1].id : '';
  }, [targetId, revisions]);

  const baseQuote = revisions.find((r) => r.id === effectiveBaseId) ?? null;
  const targetQuote = revisions.find((r) => r.id === effectiveTargetId) ?? null;

  const diff = useMemo(() => {
    if (!baseQuote || !targetQuote) return null;
    return compareQuoteRevisions(baseQuote, targetQuote);
  }, [baseQuote, targetQuote]);

  if (!isOpen) {
    return null;
  }

  const nextRevNumber =
    Math.max(
      activeQuote.revisionNumber ?? 0,
      ...revisions.map((r) => r.revisionNumber ?? 0),
    ) + 1;

  const handleSubmitRevision = () => {
    onCreateRevision(changeNote.trim());
    setChangeNote('');
  };

  return (
    <div
      className="fixed inset-0 z-[55] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="revision-modal-title"
    >
      <button
        type="button"
        aria-label="Revizyon geçmişi penceresini kapat"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
      />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <History className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="revision-modal-title"
                className="text-base font-bold text-slate-900"
              >
                Teklif Revizyon Geçmişi &amp; Fark Analizi
              </h2>
              <p className="text-xs text-slate-500">
                Aktif sürüm:{' '}
                <strong className="text-slate-700">
                  {formatRevisionLabel(activeQuote)}
                </strong>{' '}
                • Kayıtlı revizyon: {revisions.length}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Pencereyi kapat"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Create new revision */}
          <section className="rounded-xl border border-blue-200 bg-blue-50/40 p-4">
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-blue-950">
              <GitBranch className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              Yeni Revizyon Oluştur (Rev.{nextRevNumber})
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmitRevision();
              }}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <label htmlFor="revision-change-note" className="sr-only">
                Değişiklik notu
              </label>
              <input
                id="revision-change-note"
                type="text"
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder="Değişiklik notu (örn: Navlun güncellendi, kâr marjı %20)"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-blue-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Rev.{nextRevNumber} Olarak Kaydet</span>
              </button>
            </form>
            {revisions.length === 0 && (
              <p className="mt-2 text-[11px] text-slate-600">
                İlk revizyon oluşturulduğunda mevcut teklif baz sürüm (Rev.0)
                olarak otomatik saklanır.
              </p>
            )}
          </section>

          {/* Revisions List */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Kayıtlı Sürümler
            </h3>
            {revisions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                Henüz bu teklif için kayıtlı bir revizyon zinciri yok. Yukarıdan
                ilk revizyonu kaydederek karşılaştırmayı başlatabilirsiniz.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                {revisions.map((rev) => {
                  const isActive = rev.id === activeQuote.id;
                  return (
                    <li
                      key={rev.id}
                      className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                        isActive ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                            {formatRevisionLabel(rev)}
                          </span>
                          <span className="tabular-nums font-mono text-xs font-semibold text-slate-800">
                            {rev.terms.proformaNo || '-'}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {formatDateTr(rev.updatedAt)}
                          </span>
                          {isActive && (
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                              Açık
                            </span>
                          )}
                        </div>
                        {rev.changeNote && (
                          <p className="mt-1 text-xs text-slate-600">
                            {rev.changeNote}
                          </p>
                        )}
                      </div>

                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => onLoadRevision(rev)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Yükle</span>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Revision Diff Comparison */}
          {revisions.length >= 2 && diff && baseQuote && targetQuote && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-200 pt-4">
                <h3 className="text-sm font-bold text-slate-900">
                  Sürüm Fark Karşılaştırması
                </h3>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor="diff-base-rev"
                      className="font-semibold text-slate-600"
                    >
                      Baz:
                    </label>
                    <select
                      id="diff-base-rev"
                      value={effectiveBaseId}
                      onChange={(e) => setBaseId(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                    >
                      {revisions.map((r) => (
                        <option key={r.id} value={r.id}>
                          {formatRevisionLabel(r)} ({r.terms.proformaNo})
                        </option>
                      ))}
                    </select>
                  </div>

                  <span className="text-slate-400">→</span>

                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor="diff-target-rev"
                      className="font-semibold text-slate-600"
                    >
                      Hedef:
                    </label>
                    <select
                      id="diff-target-rev"
                      value={effectiveTargetId}
                      onChange={(e) => setTargetId(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                    >
                      {revisions.map((r) => (
                        <option key={r.id} value={r.id}>
                          {formatRevisionLabel(r)} ({r.terms.proformaNo})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {diff.currencyChanged && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                    aria-hidden="true"
                  />
                  <span>
                    Teklif para birimi değişmiş ({diff.baseCurrency} →{' '}
                    {diff.targetCurrency}). Fiyat farkları doğrudan aynı birimde
                    karşılaştırılamayabilir.
                  </span>
                </div>
              )}

              {/* Incoterms Price & Profit Diff Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Incoterm</th>
                      <th className="px-3 py-2.5 text-right">
                        Baz ({diff.baseCurrency})
                      </th>
                      <th className="px-3 py-2.5 text-right">
                        Hedef ({diff.targetCurrency})
                      </th>
                      <th className="px-3 py-2.5 text-right">Fiyat Farkı</th>
                      <th className="px-3 py-2.5 text-right">Kâr Farkı</th>
                      <th className="px-3 py-2.5 text-right">Marj Δ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {INCOTERMS.map((term) => {
                      const row = diff.incoterms[term];
                      return (
                        <tr key={term}>
                          <td className="px-3 py-2 font-bold text-slate-900">
                            {term}
                          </td>
                          <td className="tabular-nums px-3 py-2 text-right text-slate-600">
                            {formatMoney(row.basePrice, diff.baseCurrency)}
                          </td>
                          <td className="tabular-nums px-3 py-2 text-right font-semibold text-slate-900">
                            {formatMoney(row.targetPrice, diff.targetCurrency)}
                          </td>
                          <td
                            className={`tabular-nums px-3 py-2 text-right font-semibold ${
                              diff.currencyChanged
                                ? 'text-slate-400'
                                : deltaTone(row.priceDelta)
                            }`}
                          >
                            {diff.currencyChanged ? (
                              '—'
                            ) : (
                              <>
                                {row.priceDelta > 0 ? '+' : ''}
                                {formatMoney(row.priceDelta, diff.targetCurrency)}
                                {row.priceDeltaPct !== null && (
                                  <span className="ml-1 text-[10px] font-normal">
                                    ({row.priceDeltaPct > 0 ? '+' : ''}
                                    {formatNumber(row.priceDeltaPct, 1)}%)
                                  </span>
                                )}
                              </>
                            )}
                          </td>
                          <td
                            className={`tabular-nums px-3 py-2 text-right font-semibold ${
                              diff.currencyChanged
                                ? 'text-slate-400'
                                : profitDeltaTone(row.profitDelta)
                            }`}
                          >
                            {diff.currencyChanged ? (
                              '—'
                            ) : (
                              <>
                                {row.profitDelta > 0 ? '+' : ''}
                                {formatMoney(row.profitDelta, diff.targetCurrency)}
                              </>
                            )}
                          </td>
                          <td
                            className={`tabular-nums px-3 py-2 text-right font-semibold ${profitDeltaTone(row.marginDeltaPct)}`}
                          >
                            {row.marginDeltaPct > 0 ? '+' : ''}
                            {formatNumber(row.marginDeltaPct, 2)} pp
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Driver Diff Cards */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <p className="mb-1.5 font-bold text-slate-800">
                    Navlun &amp; Lojistik Farkı
                  </p>
                  <div className="space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Ana Navlun:</span>
                      <span
                        className={`tabular-nums font-semibold ${
                          diff.currencyChanged
                            ? 'text-slate-400'
                            : deltaTone(diff.logisticsChange.mainFreightDelta)
                        }`}
                      >
                        {diff.currencyChanged
                          ? '—'
                          : `${diff.logisticsChange.mainFreightDelta > 0 ? '+' : ''}${formatMoney(
                              diff.logisticsChange.mainFreightDelta,
                              diff.targetCurrency,
                            )}`}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Çıkış Lojistiği:</span>
                      <span
                        className={`tabular-nums font-semibold ${
                          diff.currencyChanged
                            ? 'text-slate-400'
                            : deltaTone(diff.logisticsChange.exportLogisticsDelta)
                        }`}
                      >
                        {diff.currencyChanged
                          ? '—'
                          : `${diff.logisticsChange.exportLogisticsDelta > 0 ? '+' : ''}${formatMoney(
                              diff.logisticsChange.exportLogisticsDelta,
                              diff.targetCurrency,
                            )}`}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Varış Masrafları:</span>
                      <span
                        className={`tabular-nums font-semibold ${
                          diff.currencyChanged
                            ? 'text-slate-400'
                            : deltaTone(diff.logisticsChange.destinationCostsDelta)
                        }`}
                      >
                        {diff.currencyChanged
                          ? '—'
                          : `${diff.logisticsChange.destinationCostsDelta > 0 ? '+' : ''}${formatMoney(
                              diff.logisticsChange.destinationCostsDelta,
                              diff.targetCurrency,
                            )}`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <p className="mb-1.5 font-bold text-slate-800">
                    Kur &amp; Kârlılık
                  </p>
                  <div className="space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Kâr Modu:</span>
                      <span className="font-semibold text-slate-900">
                        {formatProfitMode(diff.profitChange.baseMode)} →{' '}
                        {formatProfitMode(diff.profitChange.targetMode)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Kâr Oranı:</span>
                      <span className="tabular-nums font-semibold text-slate-900">
                        {formatPercent(diff.profitChange.baseRatePct, 1)} →{' '}
                        {formatPercent(diff.profitChange.targetRatePct, 1)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">FX Tamponu:</span>
                      <span className="tabular-nums font-semibold text-slate-900">
                        {formatPercent(diff.baseFxBufferPct, 1)} →{' '}
                        {formatPercent(diff.targetFxBufferPct, 1)}
                      </span>
                    </div>
                    {diff.fxRateChanges.length > 0 && (
                      <div className="mt-1 border-t border-slate-200 pt-1 text-slate-600">
                        {diff.fxRateChanges.map((fx) => (
                          <div key={fx.currency} className="flex justify-between">
                            <span>USD/{fx.currency}:</span>
                            <span className="tabular-nums font-semibold text-slate-900">
                              {formatNumber(fx.baseRate, 4)} →{' '}
                              {formatNumber(fx.targetRate, 4)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <p className="mb-1.5 font-bold text-slate-800">
                    Ürün Kalemleri (SKU)
                  </p>
                  <div className="space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Kalem Sayısı:</span>
                      <span className="tabular-nums font-semibold text-slate-900">
                        {diff.productChange.baseSkuCount} →{' '}
                        {diff.productChange.targetSkuCount}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Baz Maliyet Δ:</span>
                      <span
                        className={`tabular-nums font-semibold ${
                          diff.currencyChanged
                            ? 'text-slate-400'
                            : deltaTone(diff.productChange.productCostDelta)
                        }`}
                      >
                        {diff.currencyChanged
                          ? '—'
                          : `${diff.productChange.productCostDelta > 0 ? '+' : ''}${formatMoney(
                              diff.productChange.productCostDelta,
                              diff.targetCurrency,
                            )}`}
                      </span>
                    </div>
                    {diff.productChange.addedSkus.length > 0 && (
                      <p className="text-emerald-700">
                        + Eklenen: {diff.productChange.addedSkus.join(', ')}
                      </p>
                    )}
                    {diff.productChange.removedSkus.length > 0 && (
                      <p className="text-red-700">
                        − Çıkarılan: {diff.productChange.removedSkus.join(', ')}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
