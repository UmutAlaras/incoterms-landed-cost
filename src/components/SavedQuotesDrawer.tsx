'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Copy,
  FileText,
  FolderOpen,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Quote } from '@/types/trade';
import { formatRevisionLabel } from '@/lib/quote-diff';

export interface SavedQuotesDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  quotes: Quote[];
  activeQuoteId: string;
  onLoad: (quote: Quote) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  suppressEscape?: boolean;
}

function formatDateTr(isoString: string): string {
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

export function SavedQuotesDrawer({
  isOpen,
  onClose,
  quotes,
  activeQuoteId,
  onLoad,
  onDuplicate,
  onDelete,
  suppressEscape = false,
}: SavedQuotesDrawerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleClose = useCallback(() => {
    setConfirmDeleteId(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen || suppressEscape) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        handleClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, suppressEscape, handleClose]);

  const filteredQuotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return quotes;
    return quotes.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.terms.proformaNo.toLowerCase().includes(q) ||
        item.consignee.companyName.toLowerCase().includes(q) ||
        item.currency.quoteCurrency.toLowerCase().includes(q),
    );
  }, [quotes, searchQuery]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="saved-quotes-drawer-title"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Kayıtlı teklifler panelini kapat"
        onClick={handleClose}
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px] transition-opacity"
      />

      {/* Drawer panel */}
      <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <FolderOpen className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="saved-quotes-drawer-title"
                className="text-base font-bold text-slate-900"
              >
                Kayıtlı Teklifler
              </h2>
              <p className="text-xs text-slate-500">
                Tarayıcı hafızasında saklanan{' '}
                <span className="tabular-nums font-semibold text-slate-700">
                  {quotes.length}
                </span>{' '}
                teklif
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Paneli kapat"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search */}
        <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="saved-quotes-search" className="sr-only">
              Tekliflerde ara
            </label>
            <input
              id="saved-quotes-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Teklif adı, PI no veya alıcı ara..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {filteredQuotes.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center">
              <FileText
                className="mb-3 h-8 w-8 text-slate-400"
                aria-hidden="true"
              />
              <p className="text-sm font-semibold text-slate-700">
                {quotes.length === 0
                  ? 'Henüz kayıtlı teklif yok'
                  : 'Aramanızla eşleşen teklif bulunamadı'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {quotes.length === 0
                  ? 'Üst çubuktaki "Kaydet" butonunu kullanarak mevcut çalışmanızı saklayabilirsiniz.'
                  : 'Farklı bir anahtar kelime deneyin.'}
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {filteredQuotes.map((item) => {
                const isActive = item.id === activeQuoteId;
                const isConfirmingDelete = confirmDeleteId === item.id;
                return (
                  <li
                    key={item.id}
                    className={`rounded-xl border p-4 transition-colors ${
                      isActive
                        ? 'border-blue-300 bg-blue-50/40 ring-1 ring-blue-200'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="truncate text-sm font-bold text-slate-900">
                            {item.name || 'İsimsiz Teklif'}
                          </h3>
                          <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {formatRevisionLabel(item)}
                          </span>
                          {isActive && (
                            <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-800">
                              Açık
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {item.consignee.companyName || 'Alıcı belirtilmemiş'}
                        </p>
                        {item.changeNote && (
                          <p className="mt-1 truncate text-[11px] italic text-slate-600">
                            {item.changeNote}
                          </p>
                        )}
                      </div>

                      <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                        {item.currency.quoteCurrency}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-500">
                      <span className="tabular-nums">
                        PI: {item.terms.proformaNo || '-'}
                      </span>
                      <span aria-hidden="true">•</span>
                      <span className="tabular-nums">
                        {item.products.length} Kalem
                      </span>
                      <span aria-hidden="true">•</span>
                      <span className="tabular-nums">
                        {formatDateTr(item.updatedAt)}
                      </span>
                    </div>

                    {isConfirmingDelete ? (
                      <div className="mt-3.5 flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
                        <span className="text-xs font-semibold text-red-900">
                          Silinsin mi?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
                          >
                            Vazgeç
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDelete(item.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-red-700 cursor-pointer"
                          >
                            Evet, Sil
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onLoad(item);
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Yükle</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onDuplicate(item.id)}
                          title="Teklifi kopyala"
                          aria-label={`${item.name || 'Teklif'} kopyala`}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Kopyala</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          title="Teklifi sil"
                          aria-label={`${item.name || 'Teklif'} sil`}
                          className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
