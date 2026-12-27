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
  FxRateType,
  Incoterm,
  LogisticsCosts,
  PdfLanguage,
  ProductLineItem,
  ProfitMode,
  Quote,
  TradeDocumentType,
} from '@/types/trade';
import type { LiveFxRatesResponse } from '@/lib/fx-rates';
import { calculateQuote } from '@/lib/trade-calculator';
import { createDemoQuote, createEmptyQuote } from '@/lib/demo-scenarios';
import {
  EXPORTER_PROFILE_STORAGE_KEY,
  localStorageQuoteRepository,
  SAVED_QUOTES_STORAGE_KEY,
} from '@/lib/storage';
import { generateTradeDocumentPdf } from '@/lib/pdf-generator';
import {
  formatRevisionLabel,
  getQuoteFamilyId,
  getQuoteRevisions,
} from '@/lib/quote-diff';
import { Header } from '@/components/Header';
import { QuoteFormPanel } from '@/components/QuoteForm/QuoteFormPanel';
import type { RatesFeedback } from '@/components/QuoteForm/CurrencyProfitTab';
import { KpiSummaryBar } from '@/components/Results/KpiSummaryBar';
import { IncotermsMatrix } from '@/components/Results/IncotermsMatrix';
import { CostWaterfallChart } from '@/components/Results/CostWaterfallChart';
import { SavedQuotesDrawer } from '@/components/SavedQuotesDrawer';
import { RevisionHistoryModal } from '@/components/RevisionHistoryModal';
import { ConfirmDialog } from '@/components/ConfirmDialog';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'info' | 'warning';
}

interface PendingActionState {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}

const EMPTY_QUOTES: Quote[] = [];
const storageListeners = new Set<() => void>();
let cachedRawQuotes: string | null | undefined = undefined;
let cachedParsedQuotes: Quote[] = EMPTY_QUOTES;
let cachedRawExporter: string | null | undefined = undefined;
let cachedParsedExporter: ExporterProfile | null = null;

function subscribeStorage(listener: () => void): () => void {
  storageListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (
      event.key === SAVED_QUOTES_STORAGE_KEY ||
      event.key === EXPORTER_PROFILE_STORAGE_KEY ||
      event.key === null
    ) {
      cachedRawQuotes = undefined;
      cachedRawExporter = undefined;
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
  cachedRawQuotes = undefined;
  cachedRawExporter = undefined;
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
    cachedParsedQuotes = localStorageQuoteRepository.loadAll();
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
    cachedParsedExporter = localStorageQuoteRepository.loadExporterProfile();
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
    packageType: 'carton',
  };
}

export default function HomePage() {
  const [quote, setQuote] = useState<Quote>(() => createDemoQuote());
  const [applyDefaultExporter, setApplyDefaultExporter] = useState(true);
  const [isDirty, setIsDirty] = useState(false);
  const [selectedIncoterm, setSelectedIncoterm] = useState<Incoterm>('CIF');
  const [pdfLanguage, setPdfLanguage] = useState<PdfLanguage>('en');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isRevisionsOpen, setIsRevisionsOpen] = useState(false);
  const [isFetchingRates, setIsFetchingRates] = useState(false);
  const [ratesFeedback, setRatesFeedback] = useState<RatesFeedback | null>(
    null,
  );
  const [pendingAction, setPendingAction] = useState<PendingActionState | null>(
    null,
  );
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

  const quoteRevisions = useMemo(
    () => getQuoteRevisions(savedQuotes, getQuoteFamilyId(activeQuote)),
    [savedQuotes, activeQuote],
  );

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
      toastTimerRef.current = setTimeout(
        () => {
          setToast(null);
        },
        tone === 'warning' ? 5500 : 3600,
      );
    },
    [],
  );

  const result = useMemo(() => calculateQuote(activeQuote), [activeQuote]);

  const applyDemo = useCallback(() => {
    const demo = createDemoQuote();
    const savedProfile = localStorageQuoteRepository.loadExporterProfile();
    setApplyDefaultExporter(false);
    setQuote(
      savedProfile && savedProfile.companyName.trim().length > 0
        ? { ...demo, exporter: { ...demo.exporter, ...savedProfile } }
        : demo,
    );
    setIsDirty(false);
    setRatesFeedback(null);
    showToast('Ambarlı → Hamburg demo senaryosu yüklendi.', 'info');
  }, [showToast]);

  const applyNewQuote = useCallback(() => {
    const empty = createEmptyQuote();
    const savedProfile = localStorageQuoteRepository.loadExporterProfile();
    setApplyDefaultExporter(false);
    setQuote(
      savedProfile
        ? { ...empty, exporter: { ...empty.exporter, ...savedProfile } }
        : empty,
    );
    setIsDirty(false);
    setRatesFeedback(null);
    showToast('Yeni boş teklif oluşturuldu.', 'info');
  }, [showToast]);

  const applyLoadSavedQuote = useCallback(
    (loaded: Quote) => {
      setApplyDefaultExporter(false);
      setQuote(structuredClone(loaded));
      setIsDirty(false);
      setRatesFeedback(null);
      setIsDrawerOpen(false);
      showToast(`"${loaded.name || 'Teklif'}" yüklendi.`, 'info');
    },
    [showToast],
  );

  // Quote mutation handlers
  const handleQuoteNameChange = useCallback((name: string) => {
    setIsDirty(true);
    setQuote((prev) => ({ ...prev, name }));
  }, []);

  const handleLoadDemo = useCallback(() => {
    if (!isDirty) {
      applyDemo();
      return;
    }
    setPendingAction({
      title: 'Demo senaryo yüklensin mi?',
      description:
        'Kaydedilmemiş değişiklikleriniz var. Demo senaryoyu yüklerseniz mevcut düzenlemeleriniz kaybolacak.',
      confirmLabel: 'Değişiklikleri At ve Yükle',
      onConfirm: () => {
        setPendingAction(null);
        applyDemo();
      },
    });
  }, [applyDemo, isDirty]);

  const handleNewQuote = useCallback(() => {
    if (!isDirty) {
      applyNewQuote();
      return;
    }
    setPendingAction({
      title: 'Yeni boş teklif oluşturulsun mu?',
      description:
        'Kaydedilmemiş değişiklikleriniz var. Yeni teklif oluşturursanız mevcut düzenlemeleriniz kaybolacak.',
      confirmLabel: 'Değişiklikleri At ve Oluştur',
      onConfirm: () => {
        setPendingAction(null);
        applyNewQuote();
      },
    });
  }, [applyNewQuote, isDirty]);

  const handleSaveQuote = useCallback(() => {
    const nowIso = new Date().toISOString();
    const updatedQuote: Quote = { ...activeQuote, updatedAt: nowIso };
    const { saved } = localStorageQuoteRepository.saveWithStatus(updatedQuote);
    notifyStorageChanged();
    if (saved) {
      setApplyDefaultExporter(false);
      setQuote(updatedQuote);
      setIsDirty(false);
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
      if (!isDirty) {
        applyLoadSavedQuote(loaded);
        return;
      }
      setPendingAction({
        title: 'Kayıtlı teklif yüklensin mi?',
        description: `Kaydedilmemiş değişiklikleriniz var. "${loaded.name || 'Teklif'}" kaydını yüklerseniz mevcut düzenlemeleriniz kaybolacak.`,
        confirmLabel: 'Değişiklikleri At ve Yükle',
        onConfirm: () => {
          setPendingAction(null);
          applyLoadSavedQuote(loaded);
        },
      });
    },
    [applyLoadSavedQuote, isDirty],
  );

  const handleDuplicateSavedQuote = useCallback(
    (id: string) => {
      const { duplicated, saved } = localStorageQuoteRepository.duplicate(id);
      notifyStorageChanged();
      if (saved && duplicated) {
        showToast(`"${duplicated.name}" kopyalandı.`);
      } else if (!saved) {
        showToast(
          'Tarayıcı depolama alanı dolu olduğu için teklif kopyalanamadı. Daha küçük bir logo deneyin veya eski teklifleri silin.',
          'warning',
        );
      }
    },
    [showToast],
  );

  const handleDeleteSavedQuote = useCallback(
    (id: string) => {
      const { saved } = localStorageQuoteRepository.removeWithStatus(id);
      notifyStorageChanged();
      if (saved) {
        showToast('Kayıtlı teklif silindi.', 'info');
      } else {
        showToast(
          'Kayıtlı teklif silinemedi. Tarayıcı depolama erişimini kontrol edin.',
          'warning',
        );
      }
    },
    [showToast],
  );

  const handleAddProduct = useCallback(() => {
    setIsDirty(true);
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
      setIsDirty(true);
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
    setIsDirty(true);
    setQuote((prev) => ({
      ...prev,
      products: prev.products.filter((item) => item.id !== id),
    }));
  }, []);

  const handleLogisticsChange = useCallback(
    (patch: Partial<LogisticsCosts>) => {
      setIsDirty(true);
      setQuote((prev) => ({
        ...prev,
        logistics: { ...prev.logistics, ...patch },
      }));
    },
    [],
  );

  const handleCurrencyChange = useCallback(
    (patch: Partial<CurrencySettings>) => {
      setIsDirty(true);
      setQuote((prev) => ({
        ...prev,
        currency: { ...prev.currency, ...patch },
      }));
    },
    [],
  );

  const handleRateChange = useCallback((code: Currency, rate: number) => {
    if (code === 'USD') return;
    setIsDirty(true);
    setRatesFeedback(null);
    setQuote((prev) => ({
      ...prev,
      currency: {
        ...prev.currency,
        rateSource: 'manual',
        ratesToUsd: {
          ...prev.currency.ratesToUsd,
          [code]: rate,
        },
      },
    }));
  }, []);

  const handleFetchLiveRates = useCallback(
    async (rateType: FxRateType) => {
      setIsFetchingRates(true);
      setRatesFeedback(null);
      try {
        const res = await fetch(`/api/rates?type=${rateType}`);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as LiveFxRatesResponse;
        localStorageQuoteRepository.saveLastLiveRates({
          ratesToUsd: data.ratesToUsd,
          source: data.source,
          rateType: data.rateType,
          effectiveDate: data.effectiveDate,
          fetchedAt: data.fetchedAt,
          ...(data.bulletinNo ? { bulletinNo: data.bulletinNo } : {}),
        });
        setQuote((prev) => ({
          ...prev,
          currency: {
            ...prev.currency,
            ratesToUsd: { ...data.ratesToUsd },
            rateSource: data.source,
            rateType: data.rateType,
            ratesFetchedAt: data.fetchedAt,
            ratesEffectiveDate: data.effectiveDate,
          },
        }));
        setIsDirty(true);

        if (data.warning) {
          setRatesFeedback({ tone: 'warning', message: data.warning });
          showToast(data.warning, 'warning');
        } else {
          const sourceLabel =
            data.source === 'frankfurter'
              ? 'ECB (Frankfurter) referans'
              : `TCMB ${rateType === 'buying' ? 'alış' : 'satış'}`;
          const msg = `${sourceLabel} kurları güncellendi (${data.effectiveDate}).`;
          setRatesFeedback({ tone: 'info', message: msg });
          showToast(msg);
        }
      } catch {
        const cachedSnapshot = localStorageQuoteRepository.loadLastLiveRates();
        if (
          cachedSnapshot &&
          activeQuote.currency.rateSource !== 'manual'
        ) {
          setQuote((prev) => ({
            ...prev,
            currency: {
              ...prev.currency,
              ratesToUsd: { ...cachedSnapshot.ratesToUsd },
              rateSource: cachedSnapshot.source,
              rateType: cachedSnapshot.rateType,
              ratesFetchedAt: cachedSnapshot.fetchedAt,
              ratesEffectiveDate: cachedSnapshot.effectiveDate,
            },
          }));
          setIsDirty(true);
          const msg = `Canlı kur servisine ulaşılamadı; tarayıcıdaki son kayıtlı kur (${cachedSnapshot.effectiveDate}) yüklendi.`;
          setRatesFeedback({ tone: 'warning', message: msg });
          showToast(msg, 'warning');
        } else {
          const msg =
            'Canlı kur servisine ulaşılamadı. Mevcut/manuel kurlar korundu.';
          setRatesFeedback({ tone: 'warning', message: msg });
          showToast(msg, 'warning');
        }
      } finally {
        setIsFetchingRates(false);
      }
    },
    [activeQuote.currency.rateSource, showToast],
  );

  const handleProfitModeChange = useCallback((profitMode: ProfitMode) => {
    setIsDirty(true);
    setQuote((prev) => ({ ...prev, profitMode }));
  }, []);

  const handleProfitRateChange = useCallback((profitRatePct: number) => {
    setIsDirty(true);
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
      setIsDirty(true);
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
      setIsDirty(true);
      setQuote((prev) => ({
        ...prev,
        consignee: { ...prev.consignee, ...patch },
      }));
    },
    [],
  );

  const handleTermsChange = useCallback((patch: Partial<CommercialTerms>) => {
    setIsDirty(true);
    setQuote((prev) => ({
      ...prev,
      terms: { ...prev.terms, ...patch },
    }));
  }, []);

  const handleSaveDefaultExporter = useCallback(() => {
    const saved = localStorageQuoteRepository.saveExporterProfile(
      activeQuote.exporter,
    );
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

  const handleCreateRevision = useCallback(
    (changeNote: string) => {
      const { revision, saved } = localStorageQuoteRepository.createRevision(
        activeQuote,
        changeNote,
      );
      notifyStorageChanged();
      if (saved && revision) {
        setApplyDefaultExporter(false);
        setQuote(revision);
        setIsDirty(false);
        showToast(
          `${formatRevisionLabel(revision)} (${revision.terms.proformaNo}) oluşturuldu.`,
        );
      } else {
        showToast(
          'Tarayıcı depolama alanı dolu olduğu için revizyon kaydedilemedi.',
          'warning',
        );
      }
    },
    [activeQuote, showToast],
  );

  const handleLoadRevision = useCallback(
    (loaded: Quote) => {
      setIsRevisionsOpen(false);
      handleLoadSavedQuote(loaded);
    },
    [handleLoadSavedQuote],
  );

  const handleDownloadPdf = useCallback(
    async (incoterm: Incoterm, docType: TradeDocumentType = 'proforma') => {
      const label =
        docType === 'commercial-invoice'
          ? 'Commercial Invoice'
          : docType === 'packing-list'
            ? 'Packing List'
            : 'Proforma Invoice';
      setIsExportingPdf(true);
      try {
        await generateTradeDocumentPdf(
          docType,
          activeQuote,
          result,
          incoterm,
          pdfLanguage,
        );
        showToast(
          `${incoterm} ${label} (${pdfLanguage.toUpperCase()} PDF) başarıyla oluşturuldu.`,
        );
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : 'PDF oluşturulurken hata oluştu.';
        showToast(msg, 'warning');
      } finally {
        setIsExportingPdf(false);
      }
    },
    [activeQuote, pdfLanguage, result, showToast],
  );

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Header
        quoteName={activeQuote.name}
        onQuoteNameChange={handleQuoteNameChange}
        savedCount={savedQuotes.length}
        isDirty={isDirty}
        revisionLabel={formatRevisionLabel(activeQuote)}
        revisionCount={quoteRevisions.length}
        onOpenRevisions={() => setIsRevisionsOpen(true)}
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
              isFetchingRates={isFetchingRates}
              ratesFeedback={ratesFeedback}
              onFetchLiveRates={handleFetchLiveRates}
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
              transportMode={activeQuote.logistics.transportMode}
              pdfLanguage={pdfLanguage}
              isExportingPdf={isExportingPdf}
              onPdfLanguageChange={setPdfLanguage}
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
        suppressEscape={pendingAction !== null}
        onLoad={handleLoadSavedQuote}
        onDuplicate={handleDuplicateSavedQuote}
        onDelete={handleDeleteSavedQuote}
      />

      {/* Revision History & Diff Modal */}
      <RevisionHistoryModal
        isOpen={isRevisionsOpen}
        onClose={() => setIsRevisionsOpen(false)}
        activeQuote={activeQuote}
        revisions={quoteRevisions}
        onCreateRevision={handleCreateRevision}
        onLoadRevision={handleLoadRevision}
      />

      {/* Unsaved Changes Confirmation Dialog */}
      <ConfirmDialog
        isOpen={pendingAction !== null}
        title={pendingAction?.title ?? ''}
        description={pendingAction?.description ?? ''}
        confirmLabel={pendingAction?.confirmLabel ?? 'Devam Et'}
        onConfirm={() => pendingAction?.onConfirm()}
        onCancel={() => setPendingAction(null)}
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
