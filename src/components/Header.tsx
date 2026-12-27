'use client';

import {
  FilePlus2,
  FolderOpen,
  History,
  Save,
  Ship,
  Sparkles,
} from 'lucide-react';

export interface HeaderProps {
  quoteName: string;
  onQuoteNameChange: (name: string) => void;
  savedCount: number;
  isDirty?: boolean;
  revisionLabel?: string;
  revisionCount?: number;
  onOpenRevisions?: () => void;
  onLoadDemo: () => void;
  onNewQuote: () => void;
  onSaveQuote: () => void;
  onOpenSavedDrawer: () => void;
}

export function Header({
  quoteName,
  onQuoteNameChange,
  savedCount,
  isDirty = false,
  revisionLabel = 'Rev.0',
  revisionCount = 0,
  onOpenRevisions,
  onLoadDemo,
  onNewQuote,
  onSaveQuote,
  onOpenSavedDrawer,
}: HeaderProps) {
  return (
    <header className="sm:sticky sm:top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/90">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        {/* Brand + editable active quote title */}
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:gap-4 min-w-0">
          <div className="flex items-center gap-3 shrink-0">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs"
              aria-hidden="true"
            >
              <Ship className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <h1 className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                Incoterms 2020 &amp; Landed Cost
              </h1>
              <p className="text-xs font-medium text-slate-500">
                Proforma, CI &amp; Packing List PDF Motoru
              </p>
            </div>
          </div>

          <div className="hidden h-7 w-px bg-slate-200 sm:block" aria-hidden="true" />

          <div className="flex-1 min-w-0 max-w-md">
            <label htmlFor="active-quote-name" className="sr-only">
              Aktif Teklif Adı
            </label>
            <input
              id="active-quote-name"
              type="text"
              value={quoteName}
              onChange={(e) => onQuoteNameChange(e.target.value)}
              placeholder="Teklif adı girin..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-900 transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Action controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onLoadDemo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-800 sm:text-sm cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            <span>Demo Senaryo</span>
          </button>

          <button
            type="button"
            onClick={onNewQuote}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-100 hover:text-slate-900 sm:text-sm cursor-pointer"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>Yeni</span>
          </button>

          {onOpenRevisions && (
            <button
              type="button"
              onClick={onOpenRevisions}
              aria-label={`Revizyon geçmişi ve karşılaştırma (${revisionLabel})`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-800 sm:text-sm cursor-pointer"
            >
              <History className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span className="tabular-nums">{revisionLabel}</span>
              {revisionCount > 1 && (
                <span className="tabular-nums rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold leading-none text-slate-700">
                  {revisionCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onSaveQuote}
            title={isDirty ? 'Kaydedilmemiş değişiklikler var' : undefined}
            aria-label={
              isDirty
                ? 'Teklifi kaydet (kaydedilmemiş değişiklikler var)'
                : 'Teklifi kaydet'
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 active:bg-blue-900 sm:text-sm cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kaydet</span>
            {isDirty && (
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-amber-300"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSavedDrawer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-900 px-3 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 sm:text-sm cursor-pointer"
          >
            <FolderOpen className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
            <span>Teklifler</span>
            <span className="tabular-nums rounded-full bg-white/15 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
              {savedCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
