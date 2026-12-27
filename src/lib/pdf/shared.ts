import { jsPDF } from 'jspdf';
import autoTable, { type CellHookData, type RowInput } from 'jspdf-autotable';
import type {
  Currency,
  Incoterm,
  PdfLanguage,
  Quote,
  QuoteCalculationResult,
  TradeDocumentType,
} from '@/types/trade';
import {
  UNIT_LABELS,
  formatMoneyIso,
  formatNumber,
  formatPercent,
  getIncotermLocation,
  getUnitSummary,
} from '../format';
import { roundCurrency } from '../trade-calculator';
import {
  getPdfTranslations,
  isRtlLanguage,
  shapeAndReorderArabicLine,
  type PdfTranslations,
} from '../pdf-i18n';
import {
  registerUnicodePdfFont,
  type UnicodePdfFontData,
} from './fonts';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: {
    finalY?: number;
  };
};

type SupportedImageFormat = 'PNG' | 'JPEG' | 'WEBP';

export interface PdfRenderOptions {
  lang?: PdfLanguage;
  fontData?: UnicodePdfFontData;
}

export interface PdfRenderContext {
  lang: PdfLanguage;
  isRtl: boolean;
  t: PdfTranslations;
  fontFamily: string;
  unicodeFontActive: boolean;
}

export interface ChargeLine {
  label: string;
  amount: number;
}

export interface ReconciledLineRow {
  itemNo: number;
  description: string;
  hsCode: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalAmount: number;
}

export interface HeaderConfig {
  title: string;
  subtitle: string;
  metaRows: Array<{ label: string; value: string; accent?: boolean }>;
}

// Corporate color palette (RGB tuples for jsPDF)
export const COLOR_NAVY: [number, number, number] = [15, 23, 42]; // #0F172A
export const COLOR_ACCENT: [number, number, number] = [30, 58, 138]; // #1E3A8A
export const COLOR_TEXT: [number, number, number] = [30, 41, 59]; // #1E293B
export const COLOR_MUTED: [number, number, number] = [71, 85, 105]; // #475569
export const COLOR_LABEL: [number, number, number] = [100, 116, 139]; // #64748B
export const COLOR_SURFACE: [number, number, number] = [248, 250, 252]; // #F8FAFC
export const COLOR_SUBTOTAL_BG: [number, number, number] = [239, 246, 255]; // #EFF6FF
export const COLOR_BORDER: [number, number, number] = [203, 213, 225]; // #CBD5E1
export const COLOR_RULE: [number, number, number] = [226, 232, 240]; // #E2E8F0
export const COLOR_WHITE: [number, number, number] = [255, 255, 255];

// A4 portrait geometry (mm)
export const PAGE_WIDTH = 210;
export const PAGE_HEIGHT = 297;
export const MARGIN_LEFT = 14;
export const MARGIN_RIGHT = 14;
export const MARGIN_BOTTOM = 18;
export const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT; // 182mm
export const FOOTER_BLOCK_MIN_HEIGHT = 55;

const CHAR_REPLACEMENTS: Array<[RegExp, string]> = [
  [/ğ/g, 'g'],
  [/Ğ/g, 'G'],
  [/ş/g, 's'],
  [/Ş/g, 'S'],
  [/ı/g, 'i'],
  [/İ/g, 'I'],
  [/₺/g, 'TRY'],
  [/€/g, 'EUR'],
  [/£/g, 'GBP'],
  [/→/g, '->'],
  [/←/g, '<-'],
  [/↔/g, '<->'],
  [/≥/g, '>='],
  [/≤/g, '<='],
  [/[–—−]/g, '-'],
  [/[’‘]/g, "'"],
  [/[“”]/g, '"'],
  [/…/g, '...'],
  [/\u00A0/g, ' '],
];

/**
 * Sanitizes text for standard jsPDF Helvetica (WinAnsi / cp1252) rendering.
 */
export function sanitizePdfText(text: string): string {
  if (typeof text !== 'string' || text.length === 0) {
    return '';
  }

  let output = text.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' ');

  for (const [pattern, replacement] of CHAR_REPLACEMENTS) {
    output = output.replace(pattern, replacement);
  }

  output = output.replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '');

  return output;
}

export function createRenderContext(
  doc: jsPDF,
  options?: PdfRenderOptions,
): PdfRenderContext {
  const lang: PdfLanguage = options?.lang ?? 'en';
  const t = getPdfTranslations(lang);
  const isRtl = isRtlLanguage(lang);

  let fontFamily = 'helvetica';
  let unicodeFontActive = false;

  if (options?.fontData) {
    fontFamily = registerUnicodePdfFont(doc, options.fontData);
    unicodeFontActive = true;
  }

  return { lang, isRtl, t, fontFamily, unicodeFontActive };
}

/**
 * Maps 'italic' to 'normal' when using embedded DejaVuSans TTF fonts
 * (only Regular and Bold faces are registered).
 */
export function setPdfFont(
  doc: jsPDF,
  ctx: PdfRenderContext,
  style: 'normal' | 'bold' | 'italic',
): void {
  const safeStyle =
    ctx.fontFamily !== 'helvetica' && style === 'italic' ? 'normal' : style;
  doc.setFont(ctx.fontFamily, safeStyle);
}

function cleanUnicodeText(raw: string): string {
  if (typeof raw !== 'string' || raw.length === 0) return '';
  return raw
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/\u00A0/g, ' ')
    .replace(/[\x00-\x09\x0B-\x1F\x7F]/g, '');
}

export function formatPdfText(
  doc: jsPDF,
  ctx: PdfRenderContext,
  raw: string,
): string {
  if (!ctx.unicodeFontActive) {
    return sanitizePdfText(raw);
  }
  const cleaned = cleanUnicodeText(raw);
  if (!cleaned) return '';
  if (!ctx.isRtl && !/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(cleaned)) {
    return cleaned;
  }
  return cleaned
    .split('\n')
    .map((line) => shapeAndReorderArabicLine(doc, line))
    .join('\n');
}

export function wrapPdfText(
  doc: jsPDF,
  ctx: PdfRenderContext,
  raw: string,
  maxWidth: number,
): string[] {
  const logical = ctx.unicodeFontActive
    ? cleanUnicodeText(raw)
    : sanitizePdfText(raw);
  const split = doc.splitTextToSize(logical, maxWidth) as string[];
  if (!ctx.unicodeFontActive) {
    return split;
  }
  return split.map((line) =>
    ctx.isRtl || /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(line)
      ? shapeAndReorderArabicLine(doc, line)
      : line,
  );
}

/**
 * Wraps Arabic/RTL autoTable cells before visual reordering so multi-line cells
 * keep logical top-to-bottom line order inside jspdf-autotable.
 */
export function formatTableCellText(
  doc: jsPDF,
  ctx: PdfRenderContext,
  raw: string,
  cellWidth: number,
  horizontalPadding: number,
  fontSize: number,
  fontStyle: 'normal' | 'bold' = 'normal',
): string {
  if (!ctx.unicodeFontActive) {
    return sanitizePdfText(raw);
  }
  const cleaned = cleanUnicodeText(raw);
  if (!cleaned) return '';
  if (!ctx.isRtl && !/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(cleaned)) {
    return cleaned;
  }
  setPdfFont(doc, ctx, fontStyle);
  doc.setFontSize(fontSize);
  const maxW = Math.max(8, cellWidth - horizontalPadding - 0.5);
  return wrapPdfText(doc, ctx, cleaned, maxW).join('\n');
}

/**
 * Mirrors columnStyles halign onto autoTable head and unspanned foot cells
 * because jspdf-autotable v5 only inherits columnStyles into body cells.
 */
export function applyColumnAlignmentToHeadAndFoot(
  columnStyles: Record<
    number,
    { cellWidth?: number; halign?: 'left' | 'center' | 'right' }
  >,
) {
  return (data: CellHookData): void => {
    if (
      (data.section === 'head' || data.section === 'foot') &&
      data.cell.colSpan === 1
    ) {
      const colAlign = columnStyles[data.column.index]?.halign;
      if (colAlign) {
        data.cell.styles.halign = colAlign;
      }
    }
  };
}

export function safeFilenamePart(raw: string): string {
  return (
    sanitizePdfText(raw || 'Draft')
      .replace(/[^A-Za-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Draft'
  );
}

export function deriveDocumentNo(
  proformaNo: string,
  docType: TradeDocumentType,
): string {
  const trimmed = proformaNo.trim();
  if (docType === 'proforma') {
    return trimmed || 'Draft';
  }
  const prefix = docType === 'commercial-invoice' ? 'CI' : 'PL';
  if (!trimmed) {
    return `${prefix}-Draft`;
  }
  if (new RegExp(`^${prefix}(?:[-_\\s]|$)`, 'i').test(trimmed)) {
    return trimmed;
  }
  if (/^PI[-_]/i.test(trimmed)) {
    return `${prefix}-${trimmed.slice(3)}`;
  }
  return `${prefix}-${trimmed}`;
}

export function safeNumber(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

export function cleanField(
  value: string | undefined | null,
  fallback = '-',
): string {
  const sanitized = sanitizePdfText(value ?? '').trim();
  return sanitized.length > 0 ? sanitized : fallback;
}

export function cleanCtxField(
  ctx: PdfRenderContext,
  value: string | undefined | null,
  fallback = '-',
): string {
  const cleaned = ctx.unicodeFontActive
    ? cleanUnicodeText(value ?? '').trim()
    : sanitizePdfText(value ?? '').trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

export function moneyIso(amount: number, currency: Currency): string {
  return sanitizePdfText(formatMoneyIso(safeNumber(amount), currency));
}

export function formatUnitPriceIso(
  row: ReconciledLineRow,
  currency: Currency,
): string {
  const unitPrice = safeNumber(row.unitPrice);
  const qty = safeNumber(row.quantity);
  if (
    qty > 0 &&
    Math.abs(roundCurrency(roundCurrency(unitPrice, 2) * qty, 2) - row.totalAmount) >=
      0.005
  ) {
    return sanitizePdfText(formatMoneyIso(unitPrice, currency, 4));
  }
  return moneyIso(unitPrice, currency);
}

export function createA4PdfDoc(): jsPDF {
  return new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
}

function detectImageFormat(dataUrl: string): SupportedImageFormat | null {
  const trimmed = dataUrl.trim().toLowerCase();
  if (trimmed.startsWith('data:image/png;')) return 'PNG';
  if (
    trimmed.startsWith('data:image/jpeg;') ||
    trimmed.startsWith('data:image/jpg;')
  ) {
    return 'JPEG';
  }
  if (trimmed.startsWith('data:image/webp;')) return 'WEBP';
  return null;
}

export function getLastTableFinalY(doc: jsPDF, fallbackY: number): number {
  const finalY = (doc as JsPdfWithAutoTable).lastAutoTable?.finalY;
  return typeof finalY === 'number' && Number.isFinite(finalY)
    ? finalY
    : fallbackY;
}

export function ensureSpace(
  doc: jsPDF,
  currentY: number,
  neededHeight: number,
): number {
  const usableBottom = PAGE_HEIGHT - MARGIN_BOTTOM;
  if (currentY + neededHeight > usableBottom) {
    doc.addPage();
    return 18;
  }
  return currentY;
}

export function drawSectionBar(
  doc: jsPDF,
  ctx: PdfRenderContext,
  x: number,
  y: number,
  width: number,
  height: number,
  title: string,
  fill: [number, number, number] = COLOR_NAVY,
): void {
  doc.setFillColor(...fill);
  doc.rect(x, y, width, height, 'F');
  setPdfFont(doc, ctx, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR_WHITE);
  if (ctx.isRtl) {
    doc.text(formatPdfText(doc, ctx, title), x + width - 2.5, y + height / 2 + 1.1, {
      align: 'right',
    });
  } else {
    doc.text(formatPdfText(doc, ctx, title), x + 2.5, y + height / 2 + 1.1);
  }
}

export function buildReconciledFinancials(
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
  ctx?: PdfRenderContext,
): {
  rows: ReconciledLineRow[];
  exwSubtotal: number;
  charges: ChargeLine[];
  grandTotal: number;
} {
  const t = ctx?.t ?? getPdfTranslations('en');
  const breakdown = result.incoterms[incoterm];
  const totalCost = safeNumber(breakdown.totalCost);
  const recommendedPrice = safeNumber(breakdown.recommendedPrice);
  const grandTotal = roundCurrency(recommendedPrice);

  const k = totalCost > 0 ? recommendedPrice / totalCost : 1;

  const productBaseCost = safeNumber(breakdown.components.productBaseCost);
  const exportPackagingCost = safeNumber(breakdown.components.exportPackaging);
  const rawExwCost = productBaseCost + exportPackagingCost;

  const hasLineItemsWithCost =
    result.lineItems.length > 0 && productBaseCost > 0;

  let exwSubtotal = hasLineItemsWithCost
    ? rawExwCost === totalCost
      ? grandTotal
      : roundCurrency(rawExwCost * k)
    : 0;

  const rows: ReconciledLineRow[] = result.lineItems.map((item, idx) => {
    const qty = safeNumber(item.quantity);
    const share = safeNumber(item.costShare);
    const rawTotal = hasLineItemsWithCost ? exwSubtotal * share : 0;
    const totalAmount = roundCurrency(rawTotal);

    return {
      itemNo: idx + 1,
      description: ctx
        ? cleanCtxField(ctx, item.name, `Item ${idx + 1}`)
        : cleanField(item.name, `Item ${idx + 1}`),
      hsCode: ctx ? cleanCtxField(ctx, item.hsCode, '-') : cleanField(item.hsCode, '-'),
      quantity: qty,
      unit: t.units[item.unit] ?? UNIT_LABELS[item.unit] ?? item.unit,
      unitPrice: 0,
      totalAmount,
    };
  });

  if (hasLineItemsWithCost && rows.length > 0) {
    const rowSum = roundCurrency(
      rows.reduce((sum, row) => sum + row.totalAmount, 0),
    );
    const rowDiff = roundCurrency(exwSubtotal - rowSum);

    if (rowDiff !== 0) {
      let adjustIdx = -1;
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        if (
          rows[i].totalAmount > 0 ||
          safeNumber(result.lineItems[i].costShare) > 0
        ) {
          adjustIdx = i;
          break;
        }
      }
      if (adjustIdx === -1) adjustIdx = rows.length - 1;
      rows[adjustIdx].totalAmount = roundCurrency(
        rows[adjustIdx].totalAmount + rowDiff,
      );
    }

    for (const row of rows) {
      row.unitPrice = row.quantity > 0 ? row.totalAmount / row.quantity : 0;
    }
  }

  const rawCharges: ChargeLine[] = [];

  if (!hasLineItemsWithCost && exportPackagingCost > 0) {
    rawCharges.push({
      label: t.exportPackaging,
      amount: roundCurrency(exportPackagingCost * k),
    });
  }

  if (incoterm === 'FOB' || incoterm === 'CIF' || incoterm === 'DDP') {
    rawCharges.push({
      label: t.exportLogistics,
      amount: roundCurrency(
        safeNumber(breakdown.components.exportLogistics) * k,
      ),
    });
  }

  if (incoterm === 'CIF' || incoterm === 'DDP') {
    rawCharges.push({
      label: t.mainFreight,
      amount: roundCurrency(safeNumber(breakdown.components.mainFreight) * k),
    });
    const insurancePct = safeNumber(quote.logistics.insuranceRatePct);
    rawCharges.push({
      label: `${t.cargoInsurance} ${formatPercent(insurancePct)})`,
      amount: roundCurrency(safeNumber(breakdown.components.insurance) * k),
    });
  }

  if (incoterm === 'DDP') {
    rawCharges.push({
      label: t.destinationHandling,
      amount: roundCurrency(
        safeNumber(breakdown.components.destinationLogistics) * k,
      ),
    });
    const dutyPct = safeNumber(quote.logistics.customsDutyPct);
    rawCharges.push({
      label: `${t.importCustomsDuty} (${formatPercent(dutyPct)})`,
      amount: roundCurrency(safeNumber(breakdown.components.customsDuty) * k),
    });
    const vatPct = safeNumber(quote.logistics.importVatPct);
    rawCharges.push({
      label: `${t.importVat} (${formatPercent(vatPct)})`,
      amount: roundCurrency(safeNumber(breakdown.components.importVat) * k),
    });
  }

  const chargesSum = roundCurrency(
    rawCharges.reduce((sum, line) => sum + line.amount, 0),
  );
  const residual = roundCurrency(grandTotal - exwSubtotal - chargesSum);

  if (residual !== 0) {
    let positiveChargeIdx = -1;
    for (let i = rawCharges.length - 1; i >= 0; i -= 1) {
      if (rawCharges[i].amount > 0) {
        positiveChargeIdx = i;
        break;
      }
    }

    if (
      positiveChargeIdx !== -1 &&
      rawCharges[positiveChargeIdx].amount + residual >= 0
    ) {
      rawCharges[positiveChargeIdx].amount = roundCurrency(
        rawCharges[positiveChargeIdx].amount + residual,
      );
    } else if (
      hasLineItemsWithCost &&
      rows.length > 0 &&
      exwSubtotal + residual >= 0
    ) {
      exwSubtotal = roundCurrency(exwSubtotal + residual);
      let adjustIdx = -1;
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        if (rows[i].totalAmount > 0) {
          adjustIdx = i;
          break;
        }
      }
      if (adjustIdx === -1) adjustIdx = rows.length - 1;
      rows[adjustIdx].totalAmount = roundCurrency(
        rows[adjustIdx].totalAmount + residual,
      );
      rows[adjustIdx].unitPrice =
        rows[adjustIdx].quantity > 0
          ? rows[adjustIdx].totalAmount / rows[adjustIdx].quantity
          : 0;
    } else if (rawCharges.length > 0) {
      const adjustIdx = rawCharges.length - 1;
      rawCharges[adjustIdx].amount = roundCurrency(
        rawCharges[adjustIdx].amount + residual,
      );
    } else if (rows.length > 0) {
      exwSubtotal = roundCurrency(exwSubtotal + residual);
      let adjustIdx = -1;
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        if (rows[i].totalAmount > 0) {
          adjustIdx = i;
          break;
        }
      }
      if (adjustIdx === -1) adjustIdx = rows.length - 1;
      rows[adjustIdx].totalAmount = roundCurrency(
        rows[adjustIdx].totalAmount + residual,
      );
      rows[adjustIdx].unitPrice =
        rows[adjustIdx].quantity > 0
          ? rows[adjustIdx].totalAmount / rows[adjustIdx].quantity
          : 0;
    } else {
      exwSubtotal = roundCurrency(exwSubtotal + residual);
    }
  }

  return { rows, exwSubtotal, charges: rawCharges, grandTotal };
}

export function drawHeader(
  doc: jsPDF,
  ctx: PdfRenderContext,
  quote: Quote,
  headerConfig: HeaderConfig,
): number {
  const startY = 12;
  const rightEdge = PAGE_WIDTH - MARGIN_RIGHT;

  // Logo + company info side (left in LTR, right in RTL)
  let logoBottomY = startY;
  const logoDataUrl = quote.exporter.logoDataUrl?.trim();
  let logoDrawn = false;

  if (logoDataUrl) {
    const format = detectImageFormat(logoDataUrl);
    if (format) {
      try {
        const props = doc.getImageProperties(logoDataUrl);
        if (props.width > 0 && props.height > 0) {
          const maxW = 48;
          const maxH = 19;
          const ratio = Math.min(maxW / props.width, maxH / props.height);
          const renderW = props.width * ratio;
          const renderH = props.height * ratio;
          const logoX = ctx.isRtl ? rightEdge - renderW : MARGIN_LEFT;
          doc.addImage(
            logoDataUrl,
            format,
            logoX,
            startY,
            renderW,
            renderH,
            undefined,
            'FAST',
          );
          logoBottomY = startY + renderH + 2.5;
          logoDrawn = true;
        }
      } catch {
        logoDrawn = false;
      }
    }
  }

  const companyName = cleanCtxField(ctx, quote.exporter.companyName, 'Exporter');
  const brandX = ctx.isRtl ? rightEdge : MARGIN_LEFT;
  const brandAlign = ctx.isRtl ? 'right' : 'left';

  if (logoDrawn) {
    setPdfFont(doc, ctx, 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR_NAVY);
    const nameLines = wrapPdfText(doc, ctx, companyName, 88);
    doc.text(nameLines.slice(0, 2), brandX, logoBottomY + 2, {
      align: brandAlign,
    });
    logoBottomY += Math.min(nameLines.length, 2) * 4 + 1;
  } else {
    setPdfFont(doc, ctx, 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...COLOR_NAVY);
    const nameLines = wrapPdfText(doc, ctx, companyName, 90);
    doc.text(nameLines.slice(0, 2), brandX, startY + 6.5, { align: brandAlign });
    logoBottomY = startY + 7 + Math.min(nameLines.length, 2) * 4.5;

    const subtitleLoc = [quote.exporter.city, quote.exporter.country]
      .map((part) => (ctx.unicodeFontActive ? cleanUnicodeText(part) : sanitizePdfText(part)).trim())
      .filter(Boolean)
      .join(', ');
    if (subtitleLoc) {
      setPdfFont(doc, ctx, 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...COLOR_MUTED);
      doc.text(formatPdfText(doc, ctx, subtitleLoc), brandX, logoBottomY, {
        align: brandAlign,
      });
      logoBottomY += 4.5;
    }
  }

  // Title & metadata box side (right in LTR, left in RTL)
  const titleX = ctx.isRtl ? MARGIN_LEFT : rightEdge;
  const titleAlign = ctx.isRtl ? 'left' : 'right';

  setPdfFont(doc, ctx, 'bold');
  doc.setFontSize(17.5);
  doc.setTextColor(...COLOR_NAVY);
  doc.text(formatPdfText(doc, ctx, headerConfig.title), titleX, startY + 6, {
    align: titleAlign,
  });

  setPdfFont(doc, ctx, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_ACCENT);
  doc.text(formatPdfText(doc, ctx, headerConfig.subtitle), titleX, startY + 10.5, {
    align: titleAlign,
  });

  const metaBoxW = 78;
  const metaBoxX = ctx.isRtl ? MARGIN_LEFT : rightEdge - metaBoxW;
  const metaBoxY = startY + 13.5;

  const metaRowHeight = 4.6;
  const metaBoxH = headerConfig.metaRows.length * metaRowHeight + 3;
  doc.setFillColor(...COLOR_SURFACE);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.rect(metaBoxX, metaBoxY, metaBoxW, metaBoxH, 'FD');

  headerConfig.metaRows.forEach((row, idx) => {
    const baselineY = metaBoxY + 4.3 + idx * metaRowHeight;
    setPdfFont(doc, ctx, 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(...COLOR_LABEL);

    if (ctx.isRtl) {
      doc.text(
        formatPdfText(doc, ctx, row.label),
        metaBoxX + metaBoxW - 2.5,
        baselineY,
        { align: 'right' },
      );
    } else {
      doc.text(formatPdfText(doc, ctx, row.label), metaBoxX + 2.5, baselineY);
    }

    setPdfFont(doc, ctx, 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(...(row.accent ? COLOR_ACCENT : COLOR_NAVY));
    const truncated =
      wrapPdfText(doc, ctx, row.value, metaBoxW - 32)[0] ?? '-';
    if (ctx.isRtl) {
      doc.text(truncated, metaBoxX + 2.5, baselineY, { align: 'left' });
    } else {
      doc.text(truncated, metaBoxX + metaBoxW - 2.5, baselineY, {
        align: 'right',
      });
    }
  });

  const dividerY = Math.max(logoBottomY, metaBoxY + metaBoxH) + 3.5;
  doc.setDrawColor(...COLOR_RULE);
  doc.setLineWidth(0.35);
  doc.line(MARGIN_LEFT, dividerY, rightEdge, dividerY);

  return dividerY + 4;
}

function buildPartyLines(
  doc: jsPDF,
  ctx: PdfRenderContext,
  profile: {
    companyName: string;
    address: string;
    city: string;
    country: string;
    taxId: string;
    contactName: string;
    email: string;
    phone: string;
  },
  innerWidth: number,
): {
  companyLines: string[];
  detailLines: Array<{ label: string; lines: string[] }>;
} {
  setPdfFont(doc, ctx, 'bold');
  doc.setFontSize(8.5);
  const companyLines = wrapPdfText(
    doc,
    ctx,
    cleanCtxField(ctx, profile.companyName, '-'),
    innerWidth,
  );

  setPdfFont(doc, ctx, 'normal');
  doc.setFontSize(7.3);

  const cityCountry = [profile.city, profile.country]
    .map((p) => (ctx.unicodeFontActive ? cleanUnicodeText(p) : sanitizePdfText(p)).trim())
    .filter(Boolean)
    .join(', ');

  const t = ctx.t;
  const rawDetails: Array<[string, string]> = [
    [t.address, cleanCtxField(ctx, profile.address, '-')],
    [t.cityCountry, cityCountry || '-'],
    [t.taxIdVat, cleanCtxField(ctx, profile.taxId, '-')],
    [t.contact, cleanCtxField(ctx, profile.contactName, '-')],
    [t.email, cleanCtxField(ctx, profile.email, '-')],
    [t.phone, cleanCtxField(ctx, profile.phone, '-')],
  ];

  const labelColW = 22;
  const valueWidth = Math.max(20, innerWidth - labelColW);

  const detailLines = rawDetails.map(([label, value]) => ({
    label,
    lines: wrapPdfText(doc, ctx, value, valueWidth),
  }));

  return { companyLines, detailLines };
}

function measurePartyHeight(parsed: ReturnType<typeof buildPartyLines>): number {
  const companyH = parsed.companyLines.length * 3.8 + 1.5;
  const detailsH = parsed.detailLines.reduce(
    (sum, item) => sum + item.lines.length * 3.4 + 0.6,
    0,
  );
  return 6 + 2.8 + companyH + detailsH + 2.5;
}

function renderPartyBox(
  doc: jsPDF,
  ctx: PdfRenderContext,
  x: number,
  y: number,
  width: number,
  height: number,
  title: string,
  parsed: ReturnType<typeof buildPartyLines>,
): void {
  const headerH = 6;
  doc.setFillColor(...COLOR_SURFACE);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.rect(x, y, width, height, 'FD');

  drawSectionBar(doc, ctx, x, y, width, headerH, title, COLOR_NAVY);

  let cursorY = y + headerH + 4;
  setPdfFont(doc, ctx, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_NAVY);
  if (ctx.isRtl) {
    doc.text(parsed.companyLines, x + width - 2.5, cursorY, { align: 'right' });
  } else {
    doc.text(parsed.companyLines, x + 2.5, cursorY);
  }
  cursorY += parsed.companyLines.length * 3.8 + 1.2;

  const labelColW = 22;
  for (const item of parsed.detailLines) {
    setPdfFont(doc, ctx, 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...COLOR_LABEL);

    if (ctx.isRtl) {
      doc.text(
        formatPdfText(doc, ctx, `${item.label}:`),
        x + width - 2.5,
        cursorY,
        { align: 'right' },
      );
      setPdfFont(doc, ctx, 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...COLOR_TEXT);
      doc.text(item.lines, x + width - 2.5 - labelColW, cursorY, {
        align: 'right',
      });
    } else {
      doc.text(formatPdfText(doc, ctx, `${item.label}:`), x + 2.5, cursorY);
      setPdfFont(doc, ctx, 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...COLOR_TEXT);
      doc.text(item.lines, x + 2.5 + labelColW, cursorY);
    }
    cursorY += item.lines.length * 3.4 + 0.6;
  }
}

export function drawPartiesSection(
  doc: jsPDF,
  ctx: PdfRenderContext,
  quote: Quote,
  startY: number,
): number {
  const gap = 6;
  const boxW = (CONTENT_WIDTH - gap) / 2; // 88mm
  const innerW = boxW - 5;

  const exporterData = buildPartyLines(doc, ctx, quote.exporter, innerW);
  const consigneeData = buildPartyLines(doc, ctx, quote.consignee, innerW);
  const boxH = Math.max(
    measurePartyHeight(exporterData),
    measurePartyHeight(consigneeData),
    36,
  );

  const exporterX = ctx.isRtl ? MARGIN_LEFT + boxW + gap : MARGIN_LEFT;
  const consigneeX = ctx.isRtl ? MARGIN_LEFT : MARGIN_LEFT + boxW + gap;

  renderPartyBox(
    doc,
    ctx,
    exporterX,
    startY,
    boxW,
    boxH,
    ctx.t.exporterTitle,
    exporterData,
  );
  renderPartyBox(
    doc,
    ctx,
    consigneeX,
    startY,
    boxW,
    boxH,
    ctx.t.consigneeTitle,
    consigneeData,
  );

  return startY + boxH + 4;
}

export function drawCommercialTermsBox(
  doc: jsPDF,
  ctx: PdfRenderContext,
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
  startY: number,
): number {
  const headerH = 6;
  const colW = CONTENT_WIDTH / 3;
  const cellPadX = 2.5;
  const cellInnerW = colW - cellPadX * 2;
  const t = ctx.t;

  const rawLoc = getIncotermLocation(quote, incoterm).trim();
  const location = ctx.unicodeFontActive
    ? cleanUnicodeText(rawLoc)
    : sanitizePdfText(rawLoc);
  const incotermValue = location ? `${incoterm} ${location}` : incoterm;

  const rows: Array<Array<{ label: string; value: string; accent?: boolean }>> = [
    [
      { label: t.incoterms2020, value: incotermValue, accent: true },
      {
        label: t.portOfLoading,
        value: cleanCtxField(ctx, quote.terms.portOfLoading, '-'),
      },
      {
        label: t.portOfDischarge,
        value: cleanCtxField(ctx, quote.terms.portOfDischarge, '-'),
      },
    ],
    [
      {
        label: t.countryOfOrigin,
        value: cleanCtxField(ctx, quote.terms.countryOfOrigin, '-'),
      },
      {
        label: t.paymentTerms,
        value: cleanCtxField(ctx, quote.terms.paymentTerms, '-'),
      },
      {
        label: t.estimatedLeadTime,
        value: cleanCtxField(ctx, quote.terms.leadTime, '-'),
      },
    ],
    [
      {
        label: t.totalNetWeightKg,
        value: `${formatNumber(safeNumber(result.totals.totalNetWeightKg), 2)} kg`,
      },
      {
        label: t.totalGrossWeightKg,
        value: `${formatNumber(safeNumber(result.totals.totalGrossWeightKg), 2)} kg`,
      },
      {
        label: t.totalVolumeCbm,
        value: `${formatNumber(safeNumber(result.totals.totalCbm), 3)} CBM`,
      },
    ],
  ];

  setPdfFont(doc, ctx, 'bold');
  doc.setFontSize(7.6);

  const measuredRows = rows.map((row) => {
    const ordered = ctx.isRtl ? [...row].reverse() : row;
    const cells = ordered.map((cell) => ({
      ...cell,
      lines: wrapPdfText(doc, ctx, cell.value, cellInnerW),
    }));
    const maxLines = Math.max(...cells.map((c) => c.lines.length), 1);
    return { cells, height: 3.4 + maxLines * 3.5 + 2.3 };
  });

  const bodyH = measuredRows.reduce((sum, r) => sum + r.height, 0);
  const totalH = headerH + bodyH;

  doc.setFillColor(...COLOR_SURFACE);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.rect(MARGIN_LEFT, startY, CONTENT_WIDTH, totalH, 'FD');

  drawSectionBar(
    doc,
    ctx,
    MARGIN_LEFT,
    startY,
    CONTENT_WIDTH,
    headerH,
    t.commercialTermsTitle,
    COLOR_ACCENT,
  );

  let rowY = startY + headerH;
  measuredRows.forEach((measured, rowIdx) => {
    if (rowIdx > 0) {
      doc.setDrawColor(...COLOR_RULE);
      doc.setLineWidth(0.2);
      doc.line(MARGIN_LEFT, rowY, MARGIN_LEFT + CONTENT_WIDTH, rowY);
    }

    measured.cells.forEach((cell, colIdx) => {
      const cellX = MARGIN_LEFT + colIdx * colW;
      if (colIdx > 0) {
        doc.setDrawColor(...COLOR_RULE);
        doc.setLineWidth(0.2);
        doc.line(cellX, rowY, cellX, rowY + measured.height);
      }

      setPdfFont(doc, ctx, 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(...COLOR_LABEL);

      const textX = ctx.isRtl ? cellX + colW - cellPadX : cellX + cellPadX;
      const textAlign = ctx.isRtl ? 'right' : 'left';
      doc.text(formatPdfText(doc, ctx, cell.label), textX, rowY + 3.2, {
        align: textAlign,
      });

      setPdfFont(doc, ctx, 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(...(cell.accent ? COLOR_ACCENT : COLOR_NAVY));
      doc.text(cell.lines, textX, rowY + 6.7, { align: textAlign });
    });

    rowY += measured.height;
  });

  return startY + totalH + 5;
}

export function drawProductTable(
  doc: jsPDF,
  ctx: PdfRenderContext,
  rows: ReconciledLineRow[],
  exwSubtotal: number,
  currency: Currency,
  startY: number,
): number {
  const t = ctx.t;
  const productHeaderWidths = [12, 58, 26, 18, 14, 26, 28];
  const ltrHeaders = [
    t.itemNo,
    t.description,
    t.hsCode,
    t.quantity,
    t.unit,
    t.unitPrice,
    t.totalAmount,
  ].map((h, i) =>
    formatTableCellText(doc, ctx, h, productHeaderWidths[i], 4.4, 7.3, 'bold'),
  );

  const ltrBodyRows: string[][] =
    rows.length > 0
      ? rows.map((row) => [
          String(row.itemNo),
          formatTableCellText(doc, ctx, row.description, 58, 4.4, 7.4, 'normal'),
          formatTableCellText(doc, ctx, row.hsCode, 26, 4.4, 7.4, 'normal'),
          formatNumber(row.quantity, Number.isInteger(row.quantity) ? 0 : 2),
          formatTableCellText(doc, ctx, row.unit, 14, 4.4, 7.4, 'normal'),
          formatUnitPriceIso(row, currency),
          moneyIso(row.totalAmount, currency),
        ])
      : [
          [
            '-',
            formatTableCellText(doc, ctx, t.noLineItems, 58, 4.4, 7.4, 'normal'),
            '-',
            '-',
            '-',
            moneyIso(0, currency),
            moneyIso(0, currency),
          ],
        ];

  const headRow = ctx.isRtl ? [...ltrHeaders].reverse() : ltrHeaders;
  const bodyRows: RowInput[] = ctx.isRtl
    ? ltrBodyRows.map((r) => [...r].reverse())
    : ltrBodyRows;

  const subtotalText = formatTableCellText(
    doc,
    ctx,
    t.goodsSubtotal,
    154,
    4.4,
    7.8,
    'bold',
  );
  const footRow: RowInput = ctx.isRtl
    ? [
        {
          content: moneyIso(exwSubtotal, currency),
          styles: { halign: 'left', fontStyle: 'bold' },
        },
        {
          content: subtotalText,
          colSpan: 6,
          styles: { halign: 'left', fontStyle: 'bold' },
        },
      ]
    : [
        {
          content: subtotalText,
          colSpan: 6,
          styles: { halign: 'right', fontStyle: 'bold' },
        },
        {
          content: moneyIso(exwSubtotal, currency),
          styles: { halign: 'right', fontStyle: 'bold' },
        },
      ];

  const columnStyles: Record<number, { cellWidth: number; halign: 'left' | 'center' | 'right' }> =
    ctx.isRtl
      ? {
          0: { cellWidth: 28, halign: 'left' },
          1: { cellWidth: 26, halign: 'left' },
          2: { cellWidth: 14, halign: 'center' },
          3: { cellWidth: 18, halign: 'left' },
          4: { cellWidth: 26, halign: 'right' },
          5: { cellWidth: 58, halign: 'right' },
          6: { cellWidth: 12, halign: 'center' },
        }
      : {
          0: { cellWidth: 12, halign: 'center' },
          1: { cellWidth: 58, halign: 'left' },
          2: { cellWidth: 26, halign: 'left' },
          3: { cellWidth: 18, halign: 'right' },
          4: { cellWidth: 14, halign: 'center' },
          5: { cellWidth: 26, halign: 'right' },
          6: { cellWidth: 28, halign: 'right' },
        };

  autoTable(doc, {
    startY,
    head: [headRow],
    body: bodyRows,
    foot: [footRow],
    theme: 'grid',
    showHead: 'everyPage',
    showFoot: 'lastPage',
    rowPageBreak: 'avoid',
    margin: {
      left: MARGIN_LEFT,
      right: MARGIN_RIGHT,
      top: 16,
      bottom: 20,
    },
    styles: {
      font: ctx.fontFamily,
      fontSize: 7.4,
      textColor: COLOR_TEXT,
      cellPadding: { top: 2.3, right: 2.2, bottom: 2.3, left: 2.2 },
      lineColor: COLOR_RULE,
      lineWidth: 0.2,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      font: ctx.fontFamily,
      fillColor: COLOR_NAVY,
      textColor: COLOR_WHITE,
      fontStyle: 'bold',
      fontSize: 7.3,
      cellPadding: { top: 2.8, right: 2.2, bottom: 2.8, left: 2.2 },
    },
    alternateRowStyles: {
      fillColor: COLOR_SURFACE,
    },
    footStyles: {
      font: ctx.fontFamily,
      fillColor: COLOR_SUBTOTAL_BG,
      textColor: COLOR_NAVY,
      fontStyle: 'bold',
      fontSize: 7.8,
      lineColor: COLOR_BORDER,
      lineWidth: 0.25,
      cellPadding: { top: 2.6, right: 2.2, bottom: 2.6, left: 2.2 },
    },
    columnStyles,
    didParseCell: applyColumnAlignmentToHeadAndFoot(columnStyles),
  });

  return getLastTableFinalY(doc, startY) + 5;
}

export function drawFinancialSummarySection(
  doc: jsPDF,
  ctx: PdfRenderContext,
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
  exwSubtotal: number,
  charges: ChargeLine[],
  grandTotal: number,
  startY: number,
): number {
  const t = ctx.t;
  const currency = result.quoteCurrency;
  const rawLoc = getIncotermLocation(quote, incoterm).trim();
  const location = ctx.unicodeFontActive
    ? cleanUnicodeText(rawLoc)
    : sanitizePdfText(rawLoc);
  const grandTotalLabel = location
    ? `${t.grandTotal} (${incoterm} ${location})`
    : `${t.grandTotal} (${incoterm})`;

  const leftCardW = 74;
  const summaryW = 102;
  const cardX = ctx.isRtl
    ? MARGIN_LEFT + CONTENT_WIDTH - leftCardW
    : MARGIN_LEFT;
  const summaryX = ctx.isRtl
    ? MARGIN_LEFT
    : MARGIN_LEFT + CONTENT_WIDTH - summaryW;

  const breakdown = result.incoterms[incoterm];
  const transportLabel =
    t.transportModes[quote.logistics.transportMode] ?? t.transportModes.sea;
  const riskNote = t.riskNotes[incoterm];
  setPdfFont(doc, ctx, 'normal');
  doc.setFontSize(6.8);
  const riskLines = wrapPdfText(doc, ctx, riskNote, leftCardW - 5);
  const leftCardH = Math.max(30, 20 + riskLines.length * 3.1 + 3);

  const estimatedSummaryH = 7 + (1 + charges.length) * 6.4 + 9 + 11;
  const y = ensureSpace(doc, startY, Math.max(estimatedSummaryH, leftCardH + 4));

  doc.setFillColor(...COLOR_SURFACE);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.rect(cardX, y, leftCardW, leftCardH, 'FD');

  drawSectionBar(
    doc,
    ctx,
    cardX,
    y,
    leftCardW,
    5.8,
    t.shipmentSummaryTitle,
    COLOR_ACCENT,
  );

  setPdfFont(doc, ctx, 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(...COLOR_NAVY);
  if (ctx.isRtl) {
    doc.text(
      formatPdfText(doc, ctx, `${t.mode}: ${transportLabel}`),
      cardX + leftCardW - 2.5,
      y + 10,
      { align: 'right' },
    );
    doc.text(
      formatPdfText(doc, ctx, `${t.currency}: ${currency}`),
      cardX + 2.5,
      y + 10,
      { align: 'left' },
    );
  } else {
    doc.text(
      formatPdfText(doc, ctx, `${t.mode}: ${transportLabel}`),
      cardX + 2.5,
      y + 10,
    );
    doc.text(
      formatPdfText(doc, ctx, `${t.currency}: ${currency}`),
      cardX + leftCardW - 2.5,
      y + 10,
      { align: 'right' },
    );
  }

  const { hasMixedUnits, singleUnit } = getUnitSummary(result.lineItems);
  const totalUnits = safeNumber(result.totals.totalUnits);
  const totalUnitsStr = formatNumber(
    totalUnits,
    Number.isInteger(totalUnits) ? 0 : 2,
  );

  let primaryQtyText: string;
  let secondaryPriceText: string;
  if (hasMixedUnits) {
    primaryQtyText = `${t.lineItems}: ${result.lineItems.length} ${t.skus}`;
    secondaryPriceText = `${t.totalQty}: ${totalUnitsStr} ${t.mixed}`;
  } else if (singleUnit) {
    const unitLabel = t.units[singleUnit] ?? UNIT_LABELS[singleUnit] ?? singleUnit;
    primaryQtyText = `${t.totalQty}: ${totalUnitsStr} ${unitLabel}`;
    secondaryPriceText = `${t.avgPrice}: ${moneyIso(breakdown.unitSellingPrice, currency)}/${unitLabel}`;
  } else {
    primaryQtyText = t.totalUnitsZero;
    secondaryPriceText = `${t.unitPriceLabel}: ${moneyIso(0, currency)}`;
  }

  setPdfFont(doc, ctx, 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...COLOR_MUTED);
  if (ctx.isRtl) {
    doc.text(
      formatPdfText(doc, ctx, primaryQtyText),
      cardX + leftCardW - 2.5,
      y + 14.3,
      { align: 'right' },
    );
    doc.text(
      formatPdfText(doc, ctx, secondaryPriceText),
      cardX + 2.5,
      y + 14.3,
      { align: 'left' },
    );
  } else {
    doc.text(formatPdfText(doc, ctx, primaryQtyText), cardX + 2.5, y + 14.3);
    doc.text(
      formatPdfText(doc, ctx, secondaryPriceText),
      cardX + leftCardW - 2.5,
      y + 14.3,
      { align: 'right' },
    );
  }

  doc.setDrawColor(...COLOR_RULE);
  doc.setLineWidth(0.2);
  doc.line(cardX + 2.5, y + 16.5, cardX + leftCardW - 2.5, y + 16.5);

  setPdfFont(doc, ctx, 'normal');
  doc.setFontSize(6.7);
  doc.setTextColor(...COLOR_MUTED);
  if (ctx.isRtl) {
    doc.text(riskLines, cardX + leftCardW - 2.5, y + 20.2, { align: 'right' });
  } else {
    doc.text(riskLines, cardX + 2.5, y + 20.2);
  }

  const summaryRowsRaw: Array<[string, string]> = [
    [
      formatTableCellText(doc, ctx, t.goodsSubtotal, 68, 5, 7.3, 'normal'),
      moneyIso(exwSubtotal, currency),
    ],
    ...charges.map(
      (line): [string, string] => [
        formatTableCellText(doc, ctx, line.label, 68, 5, 7.3, 'normal'),
        moneyIso(line.amount, currency),
      ],
    ),
  ];

  const summaryHead = ctx.isRtl
    ? [
        formatTableCellText(doc, ctx, t.amount, 34, 5, 7.3, 'bold'),
        formatTableCellText(
          doc,
          ctx,
          `${t.financialSummary} (${currency})`,
          68,
          5,
          7.3,
          'bold',
        ),
      ]
    : [
        formatTableCellText(
          doc,
          ctx,
          `${t.financialSummary} (${currency})`,
          68,
          5,
          7.3,
          'bold',
        ),
        formatTableCellText(doc, ctx, t.amount, 34, 5, 7.3, 'bold'),
      ];

  const summaryBody: RowInput[] = ctx.isRtl
    ? summaryRowsRaw.map(([label, amt]) => [amt, label])
    : summaryRowsRaw;

  const formattedGrandTotalLabel = formatTableCellText(
    doc,
    ctx,
    grandTotalLabel,
    68,
    5,
    8.2,
    'bold',
  );
  const summaryFoot: RowInput = ctx.isRtl
    ? [moneyIso(grandTotal, currency), formattedGrandTotalLabel]
    : [formattedGrandTotalLabel, moneyIso(grandTotal, currency)];

  const summaryColumnStyles: Record<
    number,
    { cellWidth: number; halign: 'left' | 'center' | 'right' }
  > = ctx.isRtl
    ? {
        0: { cellWidth: 34, halign: 'left' },
        1: { cellWidth: 68, halign: 'right' },
      }
    : {
        0: { cellWidth: 68, halign: 'left' },
        1: { cellWidth: 34, halign: 'right' },
      };

  autoTable(doc, {
    startY: y,
    margin: {
      left: summaryX,
      right: PAGE_WIDTH - (summaryX + summaryW),
      top: 16,
      bottom: 20,
    },
    tableWidth: summaryW,
    head: [summaryHead],
    body: summaryBody,
    foot: [summaryFoot],
    theme: 'grid',
    showHead: 'firstPage',
    showFoot: 'lastPage',
    styles: {
      font: ctx.fontFamily,
      fontSize: 7.3,
      textColor: COLOR_TEXT,
      lineColor: COLOR_RULE,
      lineWidth: 0.2,
      cellPadding: { top: 2.1, right: 2.5, bottom: 2.1, left: 2.5 },
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      font: ctx.fontFamily,
      fillColor: COLOR_NAVY,
      textColor: COLOR_WHITE,
      fontStyle: 'bold',
      fontSize: 7.3,
    },
    bodyStyles: {
      fillColor: COLOR_WHITE,
    },
    alternateRowStyles: {
      fillColor: COLOR_SURFACE,
    },
    footStyles: {
      font: ctx.fontFamily,
      fillColor: COLOR_NAVY,
      textColor: COLOR_WHITE,
      fontStyle: 'bold',
      fontSize: 8.2,
      cellPadding: { top: 2.8, right: 2.5, bottom: 2.8, left: 2.5 },
    },
    columnStyles: summaryColumnStyles,
    didParseCell: applyColumnAlignmentToHeadAndFoot(summaryColumnStyles),
  });

  const summaryEndY = getLastTableFinalY(doc, y + 30);
  const noteText = incoterm === 'EXW' ? t.noteExw : t.noteNonExw;

  setPdfFont(doc, ctx, 'italic');
  doc.setFontSize(6.5);
  doc.setTextColor(...COLOR_LABEL);
  const noteLines = wrapPdfText(doc, ctx, noteText, summaryW);
  if (ctx.isRtl) {
    doc.text(noteLines, summaryX + summaryW, summaryEndY + 3.5, {
      align: 'right',
    });
  } else {
    doc.text(noteLines, summaryX, summaryEndY + 3.5);
  }
  const summarySectionEnd = summaryEndY + 3.5 + noteLines.length * 2.9;

  return Math.max(y + leftCardH, summarySectionEnd) + 5;
}

export function drawNotesSection(
  doc: jsPDF,
  ctx: PdfRenderContext,
  quote: Quote,
  startY: number,
): number {
  const rawNotes = (ctx.unicodeFontActive
    ? cleanUnicodeText(quote.terms.notes ?? '')
    : sanitizePdfText(quote.terms.notes ?? '')
  ).trim();
  if (!rawNotes) {
    return startY;
  }

  const y = ensureSpace(doc, startY, 22);

  autoTable(doc, {
    startY: y,
    margin: {
      left: MARGIN_LEFT,
      right: MARGIN_RIGHT,
      top: 16,
      bottom: 20,
    },
    tableWidth: CONTENT_WIDTH,
    head: [
      [formatTableCellText(doc, ctx, ctx.t.notesTitle, CONTENT_WIDTH, 5, 7.4, 'bold')],
    ],
    body: [
      [formatTableCellText(doc, ctx, rawNotes, CONTENT_WIDTH, 6, 7.4, 'normal')],
    ],
    theme: 'grid',
    showHead: 'everyPage',
    styles: {
      font: ctx.fontFamily,
      fontSize: 7.4,
      textColor: COLOR_TEXT,
      lineColor: COLOR_BORDER,
      lineWidth: 0.25,
      fillColor: COLOR_SURFACE,
      cellPadding: { top: 2.5, right: 3, bottom: 2.5, left: 3 },
      overflow: 'linebreak',
      halign: ctx.isRtl ? 'right' : 'left',
    },
    headStyles: {
      font: ctx.fontFamily,
      fillColor: COLOR_MUTED,
      textColor: COLOR_WHITE,
      fontStyle: 'bold',
      fontSize: 7.4,
      cellPadding: { top: 1.8, right: 2.5, bottom: 1.8, left: 2.5 },
      halign: ctx.isRtl ? 'right' : 'left',
    },
  });

  return getLastTableFinalY(doc, y + 18) + 5;
}

export function drawSignatureBox(
  doc: jsPDF,
  ctx: PdfRenderContext,
  quote: Quote,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  const headerH = 6;
  doc.setFillColor(...COLOR_WHITE);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.rect(x, y, width, height, 'FD');

  drawSectionBar(doc, ctx, x, y, width, headerH, ctx.t.signatureTitle, COLOR_NAVY);

  const companyName = cleanCtxField(ctx, quote.exporter.companyName, '-');
  setPdfFont(doc, ctx, 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...COLOR_NAVY);
  const companyLines = wrapPdfText(doc, ctx, companyName, width - 5).slice(0, 2);
  if (ctx.isRtl) {
    doc.text(companyLines, x + width - 2.5, y + headerH + 4.8, { align: 'right' });
  } else {
    doc.text(companyLines, x + 2.5, y + headerH + 4.8);
  }

  const sigLineY = y + height - 12.5;
  doc.setDrawColor(...COLOR_MUTED);
  doc.setLineWidth(0.3);
  doc.line(x + 6, sigLineY, x + width - 6, sigLineY);

  setPdfFont(doc, ctx, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR_LABEL);
  doc.text(
    formatPdfText(doc, ctx, ctx.t.signatureCaption),
    x + width / 2,
    sigLineY + 4,
    { align: 'center' },
  );

  const sigDate = cleanCtxField(ctx, quote.terms.issueDate, '____________');
  setPdfFont(doc, ctx, 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...COLOR_MUTED);
  doc.text(
    formatPdfText(doc, ctx, `${ctx.t.date}: ${sigDate}`),
    x + width / 2,
    sigLineY + 8.5,
    { align: 'center' },
  );
}

export function drawBankAndSignatureBlock(
  doc: jsPDF,
  ctx: PdfRenderContext,
  quote: Quote,
  startY: number,
): void {
  const gap = 6;
  const boxW = (CONTENT_WIDTH - gap) / 2; // 88mm
  const headerH = 6;
  const labelW = 24;
  const valMaxW = boxW - labelW - 5;
  const t = ctx.t;

  const bankFields: Array<[string, string]> = [
    [t.bankName, cleanCtxField(ctx, quote.exporter.bankName, '-')],
    [
      t.accountHolder,
      cleanCtxField(
        ctx,
        quote.exporter.accountHolder || quote.exporter.companyName,
        '-',
      ),
    ],
    [t.iban, cleanCtxField(ctx, quote.exporter.iban, '-')],
    [t.swiftBic, cleanCtxField(ctx, quote.exporter.swiftBic, '-')],
  ];

  setPdfFont(doc, ctx, 'bold');
  doc.setFontSize(7.2);
  const measuredBankFields = bankFields.map(([label, value]) => ({
    label,
    lines: wrapPdfText(doc, ctx, value, valMaxW).slice(0, 2),
  }));

  const measuredBankH =
    headerH +
    4.8 +
    measuredBankFields.reduce(
      (sum, field) => sum + field.lines.length * 3.6 + 2.8,
      0,
    ) +
    2;
  const boxH = Math.max(44, measuredBankH);

  const y = ensureSpace(doc, startY, Math.max(FOOTER_BLOCK_MIN_HEIGHT, boxH + 8));

  const bankX = ctx.isRtl ? MARGIN_LEFT + boxW + gap : MARGIN_LEFT;
  const sigX = ctx.isRtl ? MARGIN_LEFT : MARGIN_LEFT + boxW + gap;

  doc.setFillColor(...COLOR_SURFACE);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.rect(bankX, y, boxW, boxH, 'FD');

  drawSectionBar(doc, ctx, bankX, y, boxW, headerH, t.bankDetailsTitle, COLOR_NAVY);

  let bankY = y + headerH + 4.8;
  for (const field of measuredBankFields) {
    setPdfFont(doc, ctx, 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...COLOR_LABEL);

    if (ctx.isRtl) {
      doc.text(
        formatPdfText(doc, ctx, `${field.label}:`),
        bankX + boxW - 2.5,
        bankY,
        { align: 'right' },
      );
      setPdfFont(doc, ctx, 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...COLOR_NAVY);
      doc.text(field.lines, bankX + boxW - 2.5 - labelW, bankY, {
        align: 'right',
      });
    } else {
      doc.text(formatPdfText(doc, ctx, `${field.label}:`), bankX + 2.5, bankY);
      setPdfFont(doc, ctx, 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...COLOR_NAVY);
      doc.text(field.lines, bankX + 2.5 + labelW, bankY);
    }
    bankY += field.lines.length * 3.6 + 2.8;
  }

  drawSignatureBox(doc, ctx, quote, sigX, y, boxW, boxH);
}

export function drawPageChrome(doc: jsPDF, ctx: PdfRenderContext): void {
  const totalPages = doc.getNumberOfPages();

  for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
    doc.setPage(pageNum);

    doc.setFillColor(...COLOR_ACCENT);
    doc.rect(0, 0, PAGE_WIDTH, pageNum === 1 ? 4 : 2.2, 'F');

    const ruleY = PAGE_HEIGHT - 13;
    doc.setDrawColor(...COLOR_RULE);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_LEFT, ruleY, PAGE_WIDTH - MARGIN_RIGHT, ruleY);

    setPdfFont(doc, ctx, 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...COLOR_LABEL);

    const engineText = formatPdfText(doc, ctx, ctx.t.footerEngine);
    const pageText = formatPdfText(doc, ctx, ctx.t.pageOf(pageNum, totalPages));

    if (ctx.isRtl) {
      doc.text(engineText, PAGE_WIDTH - MARGIN_RIGHT, PAGE_HEIGHT - 8.5, {
        align: 'right',
      });
      doc.text(pageText, MARGIN_LEFT, PAGE_HEIGHT - 8.5, { align: 'left' });
    } else {
      doc.text(engineText, MARGIN_LEFT, PAGE_HEIGHT - 8.5);
      doc.text(pageText, PAGE_WIDTH - MARGIN_RIGHT, PAGE_HEIGHT - 8.5, {
        align: 'right',
      });
    }
  }
}
