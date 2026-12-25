'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';
import type {
  CommercialTerms,
  ConsigneeProfile,
  Currency,
  CurrencySettings,
  ExporterProfile,
  Incoterm,
  LogisticsCosts,
  ProductLineItem,
  ProfitMode,
  Quote,
} from '@/types/trade';
import { calculateQuote } from '@/lib/trade-calculator';
import { createDemoQuote, createEmptyQuote } from '@/lib/demo-scenarios';
import {
  deleteQuoteFromStorage,
  duplicateQuoteInStorage,
  EXPORTER_PROFILE_STORAGE_KEY,
  loadExporterProfile,
  loadSavedQuotes,
  SAVED_QUOTES_STORAGE_KEY,
  saveExporterProfile,
  saveQuoteWithStatus,
} from '@/lib/storage';
import { generateProformaPdf } from '@/lib/pdf-generator';
import { Header } from '@/components/Header';
import { QuoteFormPanel } from '@/components/QuoteForm/QuoteFormPanel';
import { KpiSummaryBar } from '@/components/Results/KpiSummaryBar';
import { IncotermsMatrix } from '@/components/Results/IncotermsMatrix';
import { CostWaterfallChart } from '@/components/Results/CostWaterfallChart';
import { SavedQuotesDrawer } from '@/components/SavedQuotesDrawer';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'info' | 'warning';
}

const EMPTY_QUOTES: Quote[] = [];
const storageListeners = new Set<() => void>();
let cachedRawQuotes: string | null = null;
let cachedParsedQuotes: Quote[] = EMPTY_QUOTES;
let cachedRawExporter: string | null = null;
let cachedParsedExporter: ExporterProfile | null = null;

function subscribeStorage(listener: () => void): () => void {
  storageListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (
      event.key === SAVED_QUOTES_STORAGE_KEY ||
      event.key === EXPORTER_PROFILE_STORAGE_KEY ||
      event.key === null
    ) {
      listener();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    storageListeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

function notifyStorageChanged(): void {
  cachedRawQuotes = null;
  cachedRawExporter = null;
  storageListeners.forEach((listener) => listener());
}

function getSavedQuotesSnapshot(): Quote[] {
  if (typeof window === 'undefined') {
    return EMPTY_QUOTES;
  }
  try {
    const raw = window.localStorage.getItem(SAVED_QUOTES_STORAGE_KEY);
    if (raw === cachedRawQuotes) {
      return cachedParsedQuotes;
    }
    cachedRawQuotes = raw;
    cachedParsedQuotes = loadSavedQuotes();
    return cachedParsedQuotes;
  } catch {
    return EMPTY_QUOTES;
  }
}

function getExporterProfileSnapshot(): ExporterProfile | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(EXPORTER_PROFILE_STORAGE_KEY);
    if (raw === cachedRawExporter) {
      return cachedParsedExporter;
    }
    cachedRawExporter = raw;
    cachedParsedExporter = loadExporterProfile();
    return cachedParsedExporter;
  } catch {
    return null;
  }
}

function createNewProductLine(defaultCurrency: Currency): ProductLineItem {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `sku-${crypto.randomUUID()}`
      : `sku-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    name: '',
    hsCode: '',
    quantity: 1,
    unit: 'pcs',
    unitCost: { amount: 0, currency: defaultCurrency },
    unitNetWeightKg: 0,
    unitGrossWeightKg: 0,
    totalCbm: 0,
  };
}

export default function HomePage() {
  const [quote, setQuote] = useState<Quote>(() => createDemoQuote());
  const [applyDefaultExporter, setApplyDefaultExporter] = useState(true);
  const [selectedIncoterm, setSelectedIncoterm] = useState<Incoterm>('CIF');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const savedQuotes = useSyncExternalStore(
    subscribeStorage,
    getSavedQuotesSnapshot,
    () => EMPTY_QUOTES,
  );

  const savedDefaultExporter = useSyncExternalStore(
    subscribeStorage,
    getExporterProfileSnapshot,
    () => null,
  );

  const activeQuote = useMemo<Quote>(() => {
    if (
      applyDefaultExporter &&
      savedDefaultExporter &&
      savedDefaultExporter.companyName.trim().length > 0
    ) {
      return {
        ...quote,
        exporter: { ...quote.exporter, ...savedDefaultExporter },
      };
    }
    return quote;
  }, [applyDefaultExporter, quote, savedDefaultExporter]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback(
    (message: string, tone: ToastState['tone'] = 'success') => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), message, tone });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 3600);
    },
    [],
  );

  const result = useMemo(() => calculateQuote(activeQuote), [activeQuote]);

  // Quote mutation handlers
  const handleQuoteNameChange = useCallback((name: string) => {
    setQuote((prev) => ({ ...prev, name }));
  }, []);

  const handleLoadDemo = useCallback(() => {
    const demo = createDemoQuote();
    const savedProfile = loadExporterProfile();
    setApplyDefaultExporter(false);
    setQuote(
      savedProfile && savedProfile.companyName.trim().length > 0
        ? { ...demo, exporter: { ...demo.exporter, ...savedProfile } }
        : demo,
    );
    showToast('Ambarlı → Hamburg demo senaryosu yüklendi.', 'info');
  }, [showToast]);

  const handleNewQuote = useCallback(() => {
    const empty = createEmptyQuote();
    const savedProfile = loadExporterProfile();
    setApplyDefaultExporter(false);
    setQuote(
      savedProfile
        ? { ...empty, exporter: { ...empty.exporter, ...savedProfile } }
        : empty,
    );
    showToast('Yeni boş teklif oluşturuldu.', 'info');
  }, [showToast]);

  const handleSaveQuote = useCallback(() => {
    const nowIso = new Date().toISOString();
    const updatedQuote: Quote = { ...activeQuote, updatedAt: nowIso };
    const { saved } = saveQuoteWithStatus(updatedQuote);
    setApplyDefaultExporter(false);
    setQuote(updatedQuote);
    notifyStorageChanged();
    if (saved) {
      showToast(`"${updatedQuote.name || 'Teklif'}" kaydedildi.`);
    } else {
      showToast(
        'Tarayıcı depolama alanı dolu olduğu için teklif kaydedilemedi. Daha küçük bir logo deneyin veya eski teklifleri silin.',
        'warning',
      );
    }
  }, [activeQuote, showToast]);

  const handleLoadSavedQuote = useCallback(
    (loaded: Quote) => {
      setApplyDefaultExporter(false);
      setQuote(structuredClone(loaded));
      setIsDrawerOpen(false);
      showToast(`"${loaded.name || 'Teklif'}" yüklendi.`, 'info');
    },
    [showToast],
  );

  const handleDuplicateSavedQuote = useCallback(
    (id: string) => {
      const { duplicated } = duplicateQuoteInStorage(id);
      notifyStorageChanged();
      if (duplicated) {
        showToast(`"${duplicated.name}" kopyalandı.`);
      }
    },
    [showToast],
  );

  const handleDeleteSavedQuote = useCallback(
    (id: string) => {
      deleteQuoteFromStorage(id);
      notifyStorageChanged();
      showToast('Kayıtlı teklif silindi.', 'info');
    },
    [showToast],
  );

  const handleAddProduct = useCallback(() => {
    setQuote((prev) => ({
      ...prev,
      products: [
        ...prev.products,
        createNewProductLine(prev.currency.quoteCurrency),
      ],
    }));
  }, []);

  const handleUpdateProduct = useCallback(
    (id: string, patch: Partial<ProductLineItem>) => {
      setQuote((prev) => ({
        ...prev,
        products: prev.products.map((item) =>
          item.id === id ? { ...item, ...patch } : item,
        ),
      }));
    },
    [],
  );

  const handleRemoveProduct = useCallback((id: string) => {
    setQuote((prev) => ({
      ...prev,
      products: prev.products.filter((item) => item.id !== id),
    }));
  }, []);

  const handleLogisticsChange = useCallback(
    (patch: Partial<LogisticsCosts>) => {
      setQuote((prev) => ({
        ...prev,
        logistics: { ...prev.logistics, ...patch },
      }));
    },
    [],
  );

  const handleCurrencyChange = useCallback(
    (patch: Partial<CurrencySettings>) => {
      setQuote((prev) => ({
        ...prev,
        currency: { ...prev.currency, ...patch },
      }));
    },
    [],
  );

  const handleRateChange = useCallback((code: Currency, rate: number) => {
    if (code === 'USD') return;
    setQuote((prev) => ({
      ...prev,
      currency: {
        ...prev.currency,
        ratesToUsd: {
          ...prev.currency.ratesToUsd,
          [code]: rate,
        },
      },
    }));
  }, []);

  const handleProfitModeChange = useCallback((profitMode: ProfitMode) => {
    setQuote((prev) => ({ ...prev, profitMode }));
  }, []);

  const handleProfitRateChange = useCallback((profitRatePct: number) => {
    setQuote((prev) => ({ ...prev, profitRatePct }));
  }, []);

  const handleExporterChange = useCallback(
    (patch: Partial<ExporterProfile>) => {
      const baseExporter =
        applyDefaultExporter &&
        savedDefaultExporter &&
        savedDefaultExporter.companyName.trim().length > 0
          ? savedDefaultExporter
          : null;
      setApplyDefaultExporter(false);
      setQuote((prev) => ({
        ...prev,
        exporter: {
          ...(baseExporter ? { ...prev.exporter, ...baseExporter } : prev.exporter),
          ...patch,
        },
      }));
    },
    [applyDefaultExporter, savedDefaultExporter],
  );

  const handleConsigneeChange = useCallback(
    (patch: Partial<ConsigneeProfile>) => {
      setQuote((prev) => ({
        ...prev,
        consignee: { ...prev.consignee, ...patch },
      }));
    },
    [],
  );

  const handleTermsChange = useCallback((patch: Partial<CommercialTerms>) => {
    setQuote((prev) => ({
      ...prev,
      terms: { ...prev.terms, ...patch },
    }));
  }, []);

  const handleSaveDefaultExporter = useCallback(() => {
    const saved = saveExporterProfile(activeQuote.exporter);
    notifyStorageChanged();
    if (saved) {
      showToast('Varsayılan firma ve banka bilgileri kaydedildi.');
    } else {
      showToast(
        'Tarayıcı depolama alanı dolu olduğu için firma bilgileri kaydedilemedi. Logo boyutunu küçültmeyi deneyin.',
        'warning',
      );
    }
  }, [activeQuote.exporter, showToast]);

  const handleDownloadPdf = useCallback(
    (incoterm: Incoterm) => {
      try {
        generateProformaPdf(activeQuote, result, incoterm);
        showToast(
          `${incoterm} Proforma Invoice (PDF) başarıyla oluşturuldu.`,
        );
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : 'PDF oluşturulurken hata oluştu.';
        showToast(msg, 'warning');
      }
    },
    [activeQuote, result, showToast],
  );

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Header
        quoteName={activeQuote.name}
        onQuoteNameChange={handleQuoteNameChange}
        savedCount={savedQuotes.length}
        onLoadDemo={handleLoadDemo}
        onNewQuote={handleNewQuote}
        onSaveQuote={handleSaveQuote}
        onOpenSavedDrawer={() => setIsDrawerOpen(true)}
      />

      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {/* Calculation warnings banner */}
        {result.warnings.length > 0 && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 shadow-xs"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-bold">Hesaplama Uyarıları</p>
              <ul className="list-inside list-disc space-y-0.5 text-amber-900">
                {result.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Responsive 2-column B2B workspace */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 xl:items-start">
          {/* Left: Tabbed Input Form */}
          <div className="xl:col-span-5">
            <QuoteFormPanel
              quote={activeQuote}
              result={result}
              onAddProduct={handleAddProduct}
              onUpdateProduct={handleUpdateProduct}
              onRemoveProduct={handleRemoveProduct}
              onLogisticsChange={handleLogisticsChange}
              onCurrencyChange={handleCurrencyChange}
              onRateChange={handleRateChange}
              onProfitModeChange={handleProfitModeChange}
              onProfitRateChange={handleProfitRateChange}
              onExporterChange={handleExporterChange}
              onConsigneeChange={handleConsigneeChange}
              onTermsChange={handleTermsChange}
              onSaveDefaultExporter={handleSaveDefaultExporter}
            />
          </div>

          {/* Right: Live Results Panel */}
          <div className="space-y-5 xl:col-span-7 xl:sticky xl:top-20">
            <KpiSummaryBar
              result={result}
              selectedIncoterm={selectedIncoterm}
            />

            <IncotermsMatrix
              result={result}
              selectedIncoterm={selectedIncoterm}
              onSelectIncoterm={setSelectedIncoterm}
              onDownloadPdf={handleDownloadPdf}
            />

            <CostWaterfallChart result={result} />
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-white px-4 py-3 text-center text-[11px] text-slate-500 sm:px-6 lg:px-8">
        Incoterms® 2020 hesaplamaları bilgilendirme amaçlıdır. ICC %110 sigorta ve
        çapraz kur dönüşümleri anlık olarak tarayıcınızda çalışır.
      </footer>

      {/* Saved Quotes Drawer */}
      <SavedQuotesDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        quotes={savedQuotes}
        activeQuoteId={activeQuote.id}
        onLoad={handleLoadSavedQuote}
        onDuplicate={handleDuplicateSavedQuote}
        onDelete={handleDeleteSavedQuote}
      />

      {/* Toast Feedback Banner */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl"
        >
          {toast.tone === 'success' && (
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-400"
              aria-hidden="true"
            />
          )}
          {toast.tone === 'info' && (
            <Info
              className="h-4 w-4 shrink-0 text-blue-400"
              aria-hidden="true"
            />
          )}
          {toast.tone === 'warning' && (
            <AlertTriangle
              className="h-4 w-4 shrink-0 text-amber-400"
              aria-hidden="true"
            />
          )}
          <span className="flex-1 leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Bildirimi kapat"
            className="rounded p-0.5 text-slate-400 transition-colors hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
