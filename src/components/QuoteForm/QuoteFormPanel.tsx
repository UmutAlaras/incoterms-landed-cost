'use client';

import { useState } from 'react';
import {
  Building2,
  Coins,
  Package,
  Truck,
} from 'lucide-react';
import type {
  CommercialTerms,
  ConsigneeProfile,
  Currency,
  CurrencySettings,
  ExporterProfile,
  FxRateType,
  LogisticsCosts,
  ProductLineItem,
  ProfitMode,
  Quote,
  QuoteCalculationResult,
} from '@/types/trade';
import { ProductsTab } from './ProductsTab';
import { LogisticsTab } from './LogisticsTab';
import {
  CurrencyProfitTab,
  type RatesFeedback,
} from './CurrencyProfitTab';
import { PartiesTab } from './PartiesTab';

type FormTabId = 'products' | 'logistics' | 'currency' | 'parties';

export interface QuoteFormPanelProps {
  quote: Quote;
  result: QuoteCalculationResult;
  isFetchingRates?: boolean;
  ratesFeedback?: RatesFeedback | null;
  onFetchLiveRates?: (rateType: FxRateType) => void;
  onAddProduct: () => void;
  onUpdateProduct: (id: string, patch: Partial<ProductLineItem>) => void;
  onRemoveProduct: (id: string) => void;
  onLogisticsChange: (patch: Partial<LogisticsCosts>) => void;
  onCurrencyChange: (patch: Partial<CurrencySettings>) => void;
  onRateChange: (code: Currency, rate: number) => void;
  onProfitModeChange: (mode: ProfitMode) => void;
  onProfitRateChange: (ratePct: number) => void;
  onExporterChange: (patch: Partial<ExporterProfile>) => void;
  onConsigneeChange: (patch: Partial<ConsigneeProfile>) => void;
  onTermsChange: (patch: Partial<CommercialTerms>) => void;
  onSaveDefaultExporter: () => void;
}

export function QuoteFormPanel({
  quote,
  result,
  isFetchingRates,
  ratesFeedback,
  onFetchLiveRates,
  onAddProduct,
  onUpdateProduct,
  onRemoveProduct,
  onLogisticsChange,
  onCurrencyChange,
  onRateChange,
  onProfitModeChange,
  onProfitRateChange,
  onExporterChange,
  onConsigneeChange,
  onTermsChange,
  onSaveDefaultExporter,
}: QuoteFormPanelProps) {
  const [activeTab, setActiveTab] = useState<FormTabId>('products');

  const tabs: {
    id: FormTabId;
    label: string;
    icon: typeof Package;
    badge?: number;
  }[] = [
    {
      id: 'products',
      label: 'Ürünler',
      icon: Package,
      badge: quote.products.length,
    },
    { id: 'logistics', label: 'Lojistik', icon: Truck },
    { id: 'currency', label: 'Kur & Kâr', icon: Coins },
    { id: 'parties', label: 'Taraflar', icon: Building2 },
  ];

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
      {/* Tab navigation */}
      <div
        role="tablist"
        aria-label="Teklif veri giriş sekmeleri"
        className="grid grid-cols-2 gap-1 border-b border-slate-200 bg-slate-50/80 p-1.5 sm:grid-cols-4 rounded-t-xl"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`tabpanel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                isActive
                  ? 'bg-white text-blue-800 shadow-xs ring-1 ring-slate-200'
                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{tab.label}</span>
              {typeof tab.badge === 'number' && (
                <span
                  className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                    isActive
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div className="p-4 sm:p-5">
        {activeTab === 'products' && (
          <div
            id="tabpanel-products"
            role="tabpanel"
            aria-labelledby="tab-products"
          >
            <ProductsTab
              products={quote.products}
              quoteCurrency={quote.currency.quoteCurrency}
              lineItemsCalc={result.lineItems}
              totals={result.totals}
              onAddProduct={onAddProduct}
              onUpdateProduct={onUpdateProduct}
              onRemoveProduct={onRemoveProduct}
            />
          </div>
        )}

        {activeTab === 'logistics' && (
          <div
            id="tabpanel-logistics"
            role="tabpanel"
            aria-labelledby="tab-logistics"
          >
            <LogisticsTab
              logistics={quote.logistics}
              quoteCurrency={quote.currency.quoteCurrency}
              totals={result.totals}
              onChange={onLogisticsChange}
            />
          </div>
        )}

        {activeTab === 'currency' && (
          <div
            id="tabpanel-currency"
            role="tabpanel"
            aria-labelledby="tab-currency"
          >
            <CurrencyProfitTab
              key={quote.id}
              currency={quote.currency}
              profitMode={quote.profitMode}
              profitRatePct={quote.profitRatePct}
              isFetchingRates={isFetchingRates}
              ratesFeedback={ratesFeedback}
              onFetchLiveRates={onFetchLiveRates}
              onCurrencyChange={onCurrencyChange}
              onRateChange={onRateChange}
              onProfitModeChange={onProfitModeChange}
              onProfitRateChange={onProfitRateChange}
            />
          </div>
        )}

        {activeTab === 'parties' && (
          <div
            id="tabpanel-parties"
            role="tabpanel"
            aria-labelledby="tab-parties"
          >
            <PartiesTab
              exporter={quote.exporter}
              consignee={quote.consignee}
              terms={quote.terms}
              onExporterChange={onExporterChange}
              onConsigneeChange={onConsigneeChange}
              onTermsChange={onTermsChange}
              onSaveDefaultExporter={onSaveDefaultExporter}
            />
          </div>
        )}
      </div>
    </div>
  );
}
