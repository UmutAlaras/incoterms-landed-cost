'use client';

import { Package, Plus, Trash2 } from 'lucide-react';
import type {
  Currency,
  LineItemCalculation,
  PackageType,
  ProductLineItem,
  ProductUnit,
  QuoteTotals,
} from '@/types/trade';
import { formatMoney, formatNumber, UNIT_LABELS } from '@/lib/format';
import { MoneyAmountInput } from './MoneyAmountInput';
import { NumericInput } from './NumericInput';

const UNIT_OPTIONS = Object.keys(UNIT_LABELS) as ProductUnit[];
const PACKAGE_TYPE_OPTIONS: Array<{ value: PackageType; label: string }> = [
  { value: 'carton', label: 'Koli' },
  { value: 'pallet', label: 'Palet' },
  { value: 'crate', label: 'Sandık' },
  { value: 'drum', label: 'Varil' },
  { value: 'bag', label: 'Çuval' },
  { value: 'roll', label: 'Rulo' },
];

export interface ProductsTabProps {
  products: ProductLineItem[];
  quoteCurrency: Currency;
  lineItemsCalc: LineItemCalculation[];
  totals: QuoteTotals;
  onAddProduct: () => void;
  onUpdateProduct: (id: string, patch: Partial<ProductLineItem>) => void;
  onRemoveProduct: (id: string) => void;
}

export function ProductsTab({
  products,
  quoteCurrency,
  lineItemsCalc,
  totals,
  onAddProduct,
  onUpdateProduct,
  onRemoveProduct,
}: ProductsTabProps) {
  const calcMap = new Map(lineItemsCalc.map((item) => [item.id, item]));

  return (
    <div className="space-y-4">
      {/* Header action strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Ürün Kalemleri (SKU)
          </h3>
          <p className="text-xs text-slate-500">
            Her kalem için kendi para biriminde birim maliyet, ağırlık ve CBM girin.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddProduct}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Yeni Ürün Ekle</span>
        </button>
      </div>

      {/* SKU List */}
      {products.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
          <Package className="mb-2 h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-700">
            Henüz ürün kalemi eklenmedi
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Maliyet hesaplamasını başlatmak için en az bir ürün ekleyin.
          </p>
          <button
            type="button"
            onClick={onAddProduct}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>İlk Ürünü Ekle</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {products.map((product, index) => {
            const calc = calcMap.get(product.id);
            const idPrefix = `product-${product.id}`;

            return (
              <div
                key={product.id}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition-colors hover:border-slate-300"
              >
                {/* SKU card top row */}
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="tabular-nums inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-900 text-xs font-bold text-white">
                      {index + 1}
                    </span>
                    <span className="truncate text-xs font-semibold text-slate-700">
                      {product.name.trim() || `Ürün Kalemi #${index + 1}`}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {calc && (
                      <span className="tabular-nums rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-bold text-slate-900">
                        {formatMoney(calc.convertedTotalCost, quoteCurrency)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveProduct(product.id)}
                      title="Ürün kalemini sil"
                      aria-label={`${product.name.trim() || `Ürün #${index + 1}`} kalemini sil`}
                      className="rounded-lg border border-transparent p-1.5 text-slate-400 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Primary fields */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="space-y-1 sm:col-span-7">
                    <label
                      htmlFor={`${idPrefix}-name`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Ürün Adı
                    </label>
                    <input
                      id={`${idPrefix}-name`}
                      type="text"
                      value={product.name}
                      onChange={(e) =>
                        onUpdateProduct(product.id, { name: e.target.value })
                      }
                      placeholder="Örn: CNC Paslanmaz Vana Gövdesi"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-5">
                    <label
                      htmlFor={`${idPrefix}-hs`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      GTİP / HS Code
                    </label>
                    <input
                      id={`${idPrefix}-hs`}
                      type="text"
                      value={product.hsCode}
                      onChange={(e) =>
                        onUpdateProduct(product.id, { hsCode: e.target.value })
                      }
                      placeholder="Örn: 8481.80.99.00.00"
                      className="tabular-nums w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 shadow-xs placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-3">
                    <label
                      htmlFor={`${idPrefix}-qty`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Miktar
                    </label>
                    <NumericInput
                      id={`${idPrefix}-qty`}
                      value={product.quantity}
                      onValueChange={(quantity) =>
                        onUpdateProduct(product.id, { quantity })
                      }
                      min={0}
                      placeholder="0"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-xs placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-3">
                    <label
                      htmlFor={`${idPrefix}-unit`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Birim
                    </label>
                    <select
                      id={`${idPrefix}-unit`}
                      value={product.unit}
                      onChange={(e) =>
                        onUpdateProduct(product.id, {
                          unit: e.target.value as ProductUnit,
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-900 shadow-xs hover:border-slate-300 focus:border-blue-600 focus:outline-none cursor-pointer"
                    >
                      {UNIT_OPTIONS.map((u) => (
                        <option key={u} value={u}>
                          {UNIT_LABELS[u]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-6">
                    <MoneyAmountInput
                      id={`${idPrefix}-cost`}
                      label="Birim Maliyet"
                      value={product.unitCost}
                      onChange={(unitCost) =>
                        onUpdateProduct(product.id, { unitCost })
                      }
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-4">
                    <label
                      htmlFor={`${idPrefix}-netkg`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Birim Net (kg)
                    </label>
                    <NumericInput
                      id={`${idPrefix}-netkg`}
                      value={product.unitNetWeightKg}
                      onValueChange={(unitNetWeightKg) =>
                        onUpdateProduct(product.id, { unitNetWeightKg })
                      }
                      min={0}
                      placeholder="0.00"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-xs placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-4">
                    <label
                      htmlFor={`${idPrefix}-grosskg`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Birim Brüt (kg)
                    </label>
                    <NumericInput
                      id={`${idPrefix}-grosskg`}
                      value={product.unitGrossWeightKg}
                      onValueChange={(unitGrossWeightKg) =>
                        onUpdateProduct(product.id, { unitGrossWeightKg })
                      }
                      min={0}
                      placeholder="0.00"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-xs placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-4">
                    <label
                      htmlFor={`${idPrefix}-cbm`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Toplam CBM (m³)
                    </label>
                    <NumericInput
                      id={`${idPrefix}-cbm`}
                      value={product.totalCbm}
                      onValueChange={(totalCbm) =>
                        onUpdateProduct(product.id, { totalCbm })
                      }
                      min={0}
                      placeholder="0.00"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-xs placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  {/* Packing List metadata row */}
                  <div className="space-y-1 sm:col-span-3">
                    <label
                      htmlFor={`${idPrefix}-pkg-count`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Paket Adedi
                    </label>
                    <NumericInput
                      id={`${idPrefix}-pkg-count`}
                      value={product.packageCount ?? 0}
                      onValueChange={(val) =>
                        onUpdateProduct(product.id, {
                          packageCount: val > 0 ? Math.round(val) : undefined,
                        })
                      }
                      min={0}
                      placeholder="0"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-xs placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-3">
                    <label
                      htmlFor={`${idPrefix}-pkg-type`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Ambalaj Tipi
                    </label>
                    <select
                      id={`${idPrefix}-pkg-type`}
                      value={product.packageType ?? 'carton'}
                      onChange={(e) =>
                        onUpdateProduct(product.id, {
                          packageType: e.target.value as PackageType,
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-900 shadow-xs hover:border-slate-300 focus:border-blue-600 focus:outline-none cursor-pointer"
                    >
                      {PACKAGE_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1 sm:col-span-3">
                    <label
                      htmlFor={`${idPrefix}-pkg-dims`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Ölçü (cm)
                    </label>
                    <input
                      id={`${idPrefix}-pkg-dims`}
                      type="text"
                      value={product.packageDimensionsCm ?? ''}
                      onChange={(e) =>
                        onUpdateProduct(product.id, {
                          packageDimensionsCm: e.target.value,
                        })
                      }
                      placeholder="120x80x85"
                      className="tabular-nums w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 shadow-xs placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-3">
                    <label
                      htmlFor={`${idPrefix}-marks`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Sevk İşareti
                    </label>
                    <input
                      id={`${idPrefix}-marks`}
                      type="text"
                      value={product.shippingMarks ?? ''}
                      onChange={(e) =>
                        onUpdateProduct(product.id, {
                          shippingMarks: e.target.value,
                        })
                      }
                      placeholder="AHS #1-4"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 shadow-xs placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer quick summary */}
      <div className="rounded-xl border border-slate-200 bg-slate-900 px-4 py-3 text-white">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <p className="text-[11px] font-medium text-slate-400">
              Kalem / Miktar
            </p>
            <p className="tabular-nums mt-0.5 text-sm font-bold">
              {products.length} SKU /{' '}
              {formatNumber(
                totals.totalUnits,
                Number.isInteger(totals.totalUnits) ? 0 : 2,
              )}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-400">
              Net / Brüt kg
            </p>
            <p className="tabular-nums mt-0.5 text-sm font-bold">
              {formatNumber(totals.totalNetWeightKg, 1)} /{' '}
              {formatNumber(totals.totalGrossWeightKg, 1)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-400">
              Toplam CBM
            </p>
            <p className="tabular-nums mt-0.5 text-sm font-bold">
              {formatNumber(totals.totalCbm, 2)} m³
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-[11px] font-medium text-slate-400">
              Ürün Baz Maliyet
            </p>
            <p className="tabular-nums mt-0.5 text-sm font-bold text-emerald-400">
              {formatMoney(totals.productBaseCost, quoteCurrency)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
