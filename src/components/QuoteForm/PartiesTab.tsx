'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import {
  BookmarkCheck,
  Building2,
  FileText,
  ImagePlus,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  CommercialTerms,
  ConsigneeProfile,
  ExporterProfile,
} from '@/types/trade';

const MAX_LOGO_BYTES = 1.5 * 1024 * 1024; // ~1.5 MB
const PAYMENT_PRESETS = [
  '30% Advance T/T, 70% Against Copy of B/L',
  'Irrevocable L/C at Sight',
  '100% Advance T/T',
  'CAD (Cash Against Documents)',
];

export interface PartiesTabProps {
  exporter: ExporterProfile;
  consignee: ConsigneeProfile;
  terms: CommercialTerms;
  onExporterChange: (patch: Partial<ExporterProfile>) => void;
  onConsigneeChange: (patch: Partial<ConsigneeProfile>) => void;
  onTermsChange: (patch: Partial<CommercialTerms>) => void;
  onSaveDefaultExporter: () => void;
}

function TextField({
  id,
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  className = '',
  mono = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  type?: 'text' | 'email' | 'tel' | 'date';
  className?: string;
  mono?: boolean;
}) {
  return (
    <div className={`space-y-1 ${className}`}>
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-slate-700"
      >
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none ${
          mono ? 'tabular-nums font-mono text-xs' : ''
        }`}
      />
    </div>
  );
}

export function PartiesTab({
  exporter,
  consignee,
  terms,
  onExporterChange,
  onConsigneeChange,
  onTermsChange,
  onSaveDefaultExporter,
}: PartiesTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);

  function handleLogoUpload(event: ChangeEvent<HTMLInputElement>) {
    setLogoError(null);
    const file = event.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setLogoError('Yalnızca PNG, JPEG veya WEBP görselleri yüklenebilir.');
      event.target.value = '';
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setLogoError('Logo boyutu en fazla 1.5 MB olmalıdır.');
      event.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onExporterChange({ logoDataUrl: reader.result });
      }
    };
    reader.onerror = () => {
      setLogoError('Görsel okunurken bir hata oluştu.');
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  }

  function handleRemoveLogo() {
    setLogoError(null);
    onExporterChange({ logoDataUrl: undefined });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  return (
    <div className="space-y-4">
      {/* Exporter Section */}
      <section
        aria-labelledby="section-exporter"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-900 text-white">
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <h3
              id="section-exporter"
              className="text-xs font-bold text-slate-900 sm:text-sm"
            >
              Satıcı / İhracatçı (Exporter)
            </h3>
          </div>

          <button
            type="button"
            onClick={onSaveDefaultExporter}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 transition-colors hover:bg-blue-100 cursor-pointer"
          >
            <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Varsayılan Firma Bilgisi Olarak Kaydet</span>
          </button>
        </div>

        {/* Logo Upload */}
        <div className="mb-4 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-3">
          <div className="flex flex-wrap items-center gap-3">
            {exporter.logoDataUrl ? (
              <div className="relative flex h-14 w-28 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={exporter.logoDataUrl}
                  alt="Firma logosu önizleme"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            ) : (
              <div className="flex h-14 w-28 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400">
                <ImagePlus className="h-5 w-5" aria-hidden="true" />
              </div>
            )}

            <div className="flex-1 min-w-[180px] space-y-1.5">
              <p className="text-xs font-semibold text-slate-800">
                Firma Logosu (PDF belgeleri için opsiyonel)
              </p>
              <p className="text-[11px] text-slate-500">
                PNG, JPEG veya WEBP • Maks. 1.5 MB
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="exporter-logo-input"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{exporter.logoDataUrl ? 'Logo Değiştir' : 'Logo Yükle'}</span>
                </label>
                <input
                  ref={fileInputRef}
                  id="exporter-logo-input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="sr-only"
                />

                {exporter.logoDataUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Kaldır</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {logoError && (
            <p className="mt-2 text-xs font-medium text-red-700" role="alert">
              {logoError}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            id="exp-company"
            label="Firma Ünvanı"
            value={exporter.companyName}
            onChange={(companyName) => onExporterChange({ companyName })}
            placeholder="Anadolu Makine A.Ş."
            className="sm:col-span-2"
          />
          <TextField
            id="exp-address"
            label="Adres"
            value={exporter.address}
            onChange={(address) => onExporterChange({ address })}
            placeholder="OSB Mah. 1. Cad. No: 12"
            className="sm:col-span-2"
          />
          <TextField
            id="exp-city"
            label="Şehir"
            value={exporter.city}
            onChange={(city) => onExporterChange({ city })}
            placeholder="İstanbul"
          />
          <TextField
            id="exp-country"
            label="Ülke"
            value={exporter.country}
            onChange={(country) => onExporterChange({ country })}
            placeholder="Türkiye"
          />
          <TextField
            id="exp-tax"
            label="Vergi / EORI No"
            value={exporter.taxId}
            onChange={(taxId) => onExporterChange({ taxId })}
            placeholder="TR-0680945123"
            mono
          />
          <TextField
            id="exp-contact"
            label="Yetkili Kişi"
            value={exporter.contactName}
            onChange={(contactName) => onExporterChange({ contactName })}
            placeholder="Mehmet Kaya"
          />
          <TextField
            id="exp-email"
            label="E-posta"
            type="email"
            value={exporter.email}
            onChange={(email) => onExporterChange({ email })}
            placeholder="export@firma.com"
          />
          <TextField
            id="exp-phone"
            label="Telefon"
            type="tel"
            value={exporter.phone}
            onChange={(phone) => onExporterChange({ phone })}
            placeholder="+90 212 555 0142"
          />
        </div>

        {/* Bank Details */}
        <div className="mt-4 border-t border-slate-100 pt-3">
          <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500">
            Banka Bilgileri
          </h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              id="exp-bank"
              label="Banka Adı"
              value={exporter.bankName}
              onChange={(bankName) => onExporterChange({ bankName })}
              placeholder="Türkiye İş Bankası A.Ş."
            />
            <TextField
              id="exp-holder"
              label="Hesap Sahibi"
              value={exporter.accountHolder}
              onChange={(accountHolder) => onExporterChange({ accountHolder })}
              placeholder="Firma Ünvanı"
            />
            <TextField
              id="exp-iban"
              label="IBAN"
              value={exporter.iban}
              onChange={(iban) => onExporterChange({ iban })}
              placeholder="TR00 0000 0000 0000 0000 0000 00"
              mono
            />
            <TextField
              id="exp-swift"
              label="SWIFT / BIC"
              value={exporter.swiftBic}
              onChange={(swiftBic) => onExporterChange({ swiftBic })}
              placeholder="ISBKTRISXXX"
              mono
            />
          </div>
        </div>
      </section>

      {/* Consignee Section */}
      <section
        aria-labelledby="section-consignee"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2.5">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-700 text-white">
            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <h3
            id="section-consignee"
            className="text-xs font-bold text-slate-900 sm:text-sm"
          >
            Alıcı / İthalatçı (Consignee)
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            id="con-company"
            label="Firma Ünvanı"
            value={consignee.companyName}
            onChange={(companyName) => onConsigneeChange({ companyName })}
            placeholder="RheinTech Industrie GmbH"
            className="sm:col-span-2"
          />
          <TextField
            id="con-address"
            label="Adres"
            value={consignee.address}
            onChange={(address) => onConsigneeChange({ address })}
            placeholder="Harburger Schlossstrasse 42"
            className="sm:col-span-2"
          />
          <TextField
            id="con-city"
            label="Şehir"
            value={consignee.city}
            onChange={(city) => onConsigneeChange({ city })}
            placeholder="Hamburg"
          />
          <TextField
            id="con-country"
            label="Ülke"
            value={consignee.country}
            onChange={(country) => onConsigneeChange({ country })}
            placeholder="Germany"
          />
          <TextField
            id="con-tax"
            label="Vergi / VAT No"
            value={consignee.taxId}
            onChange={(taxId) => onConsigneeChange({ taxId })}
            placeholder="DE298451726"
            mono
          />
          <TextField
            id="con-contact"
            label="Yetkili Kişi"
            value={consignee.contactName}
            onChange={(contactName) => onConsigneeChange({ contactName })}
            placeholder="Lukas Weber"
          />
          <TextField
            id="con-email"
            label="E-posta"
            type="email"
            value={consignee.email}
            onChange={(email) => onConsigneeChange({ email })}
            placeholder="procurement@buyer.example"
          />
          <TextField
            id="con-phone"
            label="Telefon"
            type="tel"
            value={consignee.phone}
            onChange={(phone) => onConsigneeChange({ phone })}
            placeholder="+49 40 555 0198"
          />
        </div>
      </section>

      {/* Commercial Terms Section */}
      <section
        aria-labelledby="section-terms"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2.5">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-blue-700 text-white">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <h3
            id="section-terms"
            className="text-xs font-bold text-slate-900 sm:text-sm"
          >
            Ticari Şartlar (Commercial Terms)
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField
            id="term-pi-no"
            label="Proforma No"
            value={terms.proformaNo}
            onChange={(proformaNo) => onTermsChange({ proformaNo })}
            placeholder="PI-2026-0142"
            mono
          />
          <TextField
            id="term-origin"
            label="Menşe Ülke (Country of Origin)"
            value={terms.countryOfOrigin}
            onChange={(countryOfOrigin) => onTermsChange({ countryOfOrigin })}
            placeholder="Turkey (TR)"
          />
          <TextField
            id="term-issue-date"
            label="Düzenleme Tarihi"
            type="date"
            value={terms.issueDate}
            onChange={(issueDate) => onTermsChange({ issueDate })}
          />
          <TextField
            id="term-validity-date"
            label="Geçerlilik Tarihi"
            type="date"
            value={terms.validityDate}
            onChange={(validityDate) => onTermsChange({ validityDate })}
          />
          <TextField
            id="term-pol"
            label="Yükleme Limanı (POL)"
            value={terms.portOfLoading}
            onChange={(portOfLoading) => onTermsChange({ portOfLoading })}
            placeholder="Istanbul Ambarli Port, TR"
          />
          <TextField
            id="term-pod"
            label="Varış Limanı (POD)"
            value={terms.portOfDischarge}
            onChange={(portOfDischarge) => onTermsChange({ portOfDischarge })}
            placeholder="Hamburg Port, DE"
          />

          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor="term-payment"
              className="block text-xs font-semibold text-slate-700"
            >
              Ödeme Şartı (Payment Terms)
            </label>
            <input
              id="term-payment"
              type="text"
              value={terms.paymentTerms}
              onChange={(e) => onTermsChange({ paymentTerms: e.target.value })}
              placeholder="30% Advance T/T, 70% Against Copy of B/L"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {PAYMENT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onTermsChange({ paymentTerms: preset })}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                    terms.paymentTerms === preset
                      ? 'border-blue-300 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-white'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <TextField
            id="term-leadtime"
            label="Teslim Süresi (Lead Time)"
            value={terms.leadTime}
            onChange={(leadTime) => onTermsChange({ leadTime })}
            placeholder="21 Days after Deposit"
            className="sm:col-span-2"
          />

          <TextField
            id="term-invoice-no"
            label="Ticari Fatura No (CI — opsiyonel)"
            value={terms.invoiceNo ?? ''}
            onChange={(invoiceNo) => onTermsChange({ invoiceNo })}
            placeholder="Otomatik (örn: CI-2026-0142)"
            mono
          />
          <TextField
            id="term-packing-no"
            label="Çeki Listesi No (PL — opsiyonel)"
            value={terms.packingListNo ?? ''}
            onChange={(packingListNo) => onTermsChange({ packingListNo })}
            placeholder="Otomatik (örn: PL-2026-0142)"
            mono
          />
          <TextField
            id="term-invoice-date"
            label="Fatura Tarihi (CI / PL — opsiyonel)"
            type="date"
            value={terms.invoiceDate ?? ''}
            onChange={(invoiceDate) => onTermsChange({ invoiceDate })}
            className="sm:col-span-2"
          />

          <div className="space-y-1 sm:col-span-2">
            <label
              htmlFor="term-origin-decl"
              className="block text-xs font-semibold text-slate-700"
            >
              Menşe Beyanı (Commercial Invoice — opsiyonel)
            </label>
            <textarea
              id="term-origin-decl"
              rows={2}
              value={terms.originDeclaration ?? ''}
              onChange={(e) =>
                onTermsChange({ originDeclaration: e.target.value })
              }
              placeholder="Boş bırakılırsa menşe ülkeye göre standart beyan kullanılır..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label
              htmlFor="term-payment-decl"
              className="block text-xs font-semibold text-slate-700"
            >
              Ödeme Beyanı (Commercial Invoice — opsiyonel)
            </label>
            <textarea
              id="term-payment-decl"
              rows={2}
              value={terms.paymentDeclaration ?? ''}
              onChange={(e) =>
                onTermsChange({ paymentDeclaration: e.target.value })
              }
              placeholder="Boş bırakılırsa ödeme şartına göre standart beyan kullanılır..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label
              htmlFor="term-notes"
              className="block text-xs font-semibold text-slate-700"
            >
              Notlar / Ambalaj Bilgisi (PDF belgesinde yer alır)
            </label>
            <textarea
              id="term-notes"
              rows={3}
              value={terms.notes ?? ''}
              onChange={(e) => onTermsChange({ notes: e.target.value })}
              placeholder="Packed in ISPM-15 heat-treated export crates..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
