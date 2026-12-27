import { jsPDF } from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import type {
  Currency,
  Incoterm,
  Quote,
  QuoteCalculationResult,
  TransportMode,
} from '@/types/trade';
import {
  INCOTERM_META,
  UNIT_LABELS,
  formatMoneyIso,
  formatNumber,
  formatPercent,
  getIncotermLocation,
  getUnitSummary,
} from './format';
import { roundCurrency } from './trade-calculator';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: {
    finalY?: number;
  };
};

type SupportedImageFormat = 'PNG' | 'JPEG' | 'WEBP';

interface ChargeLine {
  label: string;
  amount: number;
}

interface ReconciledLineRow {
  itemNo: number;
  description: string;
  hsCode: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalAmount: number;
}

// Corporate color palette (RGB tuples for jsPDF)
const COLOR_NAVY: [number, number, number] = [15, 23, 42]; // #0F172A
const COLOR_ACCENT: [number, number, number] = [30, 58, 138]; // #1E3A8A
const COLOR_TEXT: [number, number, number] = [30, 41, 59]; // #1E293B
const COLOR_MUTED: [number, number, number] = [71, 85, 105]; // #475569
const COLOR_LABEL: [number, number, number] = [100, 116, 139]; // #64748B
const COLOR_SURFACE: [number, number, number] = [248, 250, 252]; // #F8FAFC
const COLOR_SUBTOTAL_BG: [number, number, number] = [239, 246, 255]; // #EFF6FF
const COLOR_BORDER: [number, number, number] = [203, 213, 225]; // #CBD5E1
const COLOR_RULE: [number, number, number] = [226, 232, 240]; // #E2E8F0
const COLOR_WHITE: [number, number, number] = [255, 255, 255];

// A4 portrait geometry (mm)
const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN_LEFT = 14;
const MARGIN_RIGHT = 14;
const MARGIN_BOTTOM = 18;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT; // 182mm
const FOOTER_BLOCK_MIN_HEIGHT = 55;

const TRANSPORT_MODE_LABELS: Record<TransportMode, string> = {
  sea: 'Sea Freight',
  air: 'Air Freight',
  road: 'Road Freight',
};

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
 * Transliterates Turkish letters unsupported in WinAnsi (ğ/Ğ/ş/Ş/ı/İ),
 * currency symbols (₺/€/£), arrows, and typographic punctuation, then strips
 * any remaining non-WinAnsi characters outside \x20-\x7E and \xA0-\xFF.
 * Note: ® (\xAE) is preserved so "Incoterms® 2020" renders cleanly.
 */
export function sanitizePdfText(text: string): string {
  if (typeof text !== 'string' || text.length === 0) {
    return '';
  }

  let output = text.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' ');

  for (const [pattern, replacement] of CHAR_REPLACEMENTS) {
    output = output.replace(pattern, replacement);
  }

  // Strip any remaining characters unsupported by WinAnsi (preserve \n for wrapped notes)
  output = output.replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '');

  return output;
}

function safeNumber(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function cleanField(value: string | undefined | null, fallback = '-'): string {
  const sanitized = sanitizePdfText(value ?? '').trim();
  return sanitized.length > 0 ? sanitized : fallback;
}

function moneyIso(amount: number, currency: Currency): string {
  return sanitizePdfText(formatMoneyIso(safeNumber(amount), currency));
}

function formatUnitPriceIso(row: ReconciledLineRow, currency: Currency): string {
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

function detectImageFormat(dataUrl: string): SupportedImageFormat | null {
  const trimmed = dataUrl.trim().toLowerCase();
  if (trimmed.startsWith('data:image/png;')) {
    return 'PNG';
  }
  if (
    trimmed.startsWith('data:image/jpeg;') ||
    trimmed.startsWith('data:image/jpg;')
  ) {
    return 'JPEG';
  }
  if (trimmed.startsWith('data:image/webp;')) {
    return 'WEBP';
  }
  return null;
}

function getLastTableFinalY(doc: jsPDF, fallbackY: number): number {
  const finalY = (doc as JsPdfWithAutoTable).lastAutoTable?.finalY;
  return typeof finalY === 'number' && Number.isFinite(finalY)
    ? finalY
    : fallbackY;
}

function ensureSpace(doc: jsPDF, currentY: number, neededHeight: number): number {
  const usableBottom = PAGE_HEIGHT - MARGIN_BOTTOM;
  if (currentY + neededHeight > usableBottom) {
    doc.addPage();
    return 18;
  }
  return currentY;
}

function drawSectionBar(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  height: number,
  title: string,
  fill: [number, number, number] = COLOR_NAVY,
): void {
  doc.setFillColor(...fill);
  doc.rect(x, y, width, height, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR_WHITE);
  doc.text(sanitizePdfText(title), x + 2.5, y + height / 2 + 1.1);
}

/**
 * Computes cent-accurate reconciled product rows and additional Incoterm charge
 * lines so that:
 *   sum(product rows) === exwSubtotal
 *   exwSubtotal + sum(charge lines) === roundCurrency(breakdown.recommendedPrice)
 */
function buildReconciledFinancials(
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
): {
  rows: ReconciledLineRow[];
  exwSubtotal: number;
  charges: ChargeLine[];
  grandTotal: number;
} {
  const breakdown = result.incoterms[incoterm];
  const totalCost = safeNumber(breakdown.totalCost);
  const recommendedPrice = safeNumber(breakdown.recommendedPrice);
  const grandTotal = roundCurrency(recommendedPrice);

  // Commercial selling factor k (margin: 1 / (1 - p), markup: 1 + p)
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

  // Build product rows reconciled exactly to exwSubtotal
  const rows: ReconciledLineRow[] = result.lineItems.map((item, idx) => {
    const qty = safeNumber(item.quantity);
    const share = safeNumber(item.costShare);
    const rawTotal = hasLineItemsWithCost ? exwSubtotal * share : 0;
    const totalAmount = roundCurrency(rawTotal);

    return {
      itemNo: idx + 1,
      description: cleanField(item.name, `Item ${idx + 1}`),
      hsCode: cleanField(item.hsCode, '-'),
      quantity: qty,
      unit: sanitizePdfText(UNIT_LABELS[item.unit] ?? item.unit),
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
        if (rows[i].totalAmount > 0 || safeNumber(result.lineItems[i].costShare) > 0) {
          adjustIdx = i;
          break;
        }
      }
      if (adjustIdx === -1) {
        adjustIdx = rows.length - 1;
      }
      rows[adjustIdx].totalAmount = roundCurrency(
        rows[adjustIdx].totalAmount + rowDiff,
      );
    }

    for (const row of rows) {
      row.unitPrice = row.quantity > 0 ? row.totalAmount / row.quantity : 0;
    }
  }

  // Build applicable commercial delivery charge lines
  const rawCharges: ChargeLine[] = [];

  if (!hasLineItemsWithCost && exportPackagingCost > 0) {
    rawCharges.push({
      label: 'Export Packaging',
      amount: roundCurrency(exportPackagingCost * k),
    });
  }

  if (incoterm === 'FOB' || incoterm === 'CIF' || incoterm === 'DDP') {
    rawCharges.push({
      label: 'Export Logistics & Origin Charges (Inland, Customs, THC)',
      amount: roundCurrency(
        safeNumber(breakdown.components.exportLogistics) * k,
      ),
    });
  }

  if (incoterm === 'CIF' || incoterm === 'DDP') {
    rawCharges.push({
      label: 'Main International Freight',
      amount: roundCurrency(safeNumber(breakdown.components.mainFreight) * k),
    });
    const insurancePct = safeNumber(quote.logistics.insuranceRatePct);
    rawCharges.push({
      label: `Cargo Insurance (110% CIF @ ${formatPercent(insurancePct)})`,
      amount: roundCurrency(safeNumber(breakdown.components.insurance) * k),
    });
  }

  if (incoterm === 'DDP') {
    rawCharges.push({
      label: 'Destination Handling & Delivery',
      amount: roundCurrency(
        safeNumber(breakdown.components.destinationLogistics) * k,
      ),
    });
    const dutyPct = safeNumber(quote.logistics.customsDutyPct);
    rawCharges.push({
      label: `Import Customs Duty (${formatPercent(dutyPct)})`,
      amount: roundCurrency(safeNumber(breakdown.components.customsDuty) * k),
    });
    const vatPct = safeNumber(quote.logistics.importVatPct);
    rawCharges.push({
      label: `Import VAT (${formatPercent(vatPct)})`,
      amount: roundCurrency(safeNumber(breakdown.components.importVat) * k),
    });
  }

  // Reconcile residual cent so exwSubtotal + sum(charges) === grandTotal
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

    if (positiveChargeIdx !== -1 && rawCharges[positiveChargeIdx].amount + residual >= 0) {
      rawCharges[positiveChargeIdx].amount = roundCurrency(
        rawCharges[positiveChargeIdx].amount + residual,
      );
    } else if (hasLineItemsWithCost && rows.length > 0 && exwSubtotal + residual >= 0) {
      exwSubtotal = roundCurrency(exwSubtotal + residual);
      let adjustIdx = -1;
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        if (rows[i].totalAmount > 0) {
          adjustIdx = i;
          break;
        }
      }
      if (adjustIdx === -1) {
        adjustIdx = rows.length - 1;
      }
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
      if (adjustIdx === -1) {
        adjustIdx = rows.length - 1;
      }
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

function drawHeader(doc: jsPDF, quote: Quote, incoterm: Incoterm): number {
  const startY = 12;

  // Left: Optional exporter logo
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
          doc.addImage(
            logoDataUrl,
            format,
            MARGIN_LEFT,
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

  const companyName = cleanField(quote.exporter.companyName, 'Exporter');
  if (logoDrawn) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR_NAVY);
    const nameLines = doc.splitTextToSize(companyName, 88) as string[];
    doc.text(nameLines.slice(0, 2), MARGIN_LEFT, logoBottomY + 2);
    logoBottomY += Math.min(nameLines.length, 2) * 4 + 1;
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...COLOR_NAVY);
    const nameLines = doc.splitTextToSize(companyName, 90) as string[];
    doc.text(nameLines.slice(0, 2), MARGIN_LEFT, startY + 6.5);
    logoBottomY = startY + 7 + Math.min(nameLines.length, 2) * 4.5;

    const subtitleLoc = [quote.exporter.city, quote.exporter.country]
      .map((part) => sanitizePdfText(part).trim())
      .filter(Boolean)
      .join(', ');
    if (subtitleLoc) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...COLOR_MUTED);
      doc.text(subtitleLoc, MARGIN_LEFT, logoBottomY);
      logoBottomY += 4.5;
    }
  }

  // Right: Document title & metadata card
  const rightEdge = PAGE_WIDTH - MARGIN_RIGHT;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(...COLOR_NAVY);
  doc.text('PROFORMA INVOICE', rightEdge, startY + 6, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_ACCENT);
  doc.text('Commercial Quotation', rightEdge, startY + 10.5, { align: 'right' });

  const metaBoxW = 76;
  const metaBoxX = rightEdge - metaBoxW;
  const metaBoxY = startY + 13.5;
  const location = sanitizePdfText(getIncotermLocation(quote, incoterm)).trim();
  const incotermLabel = location ? `${incoterm} ${location}` : incoterm;

  const metaRows: Array<{ label: string; value: string; accent?: boolean }> = [
    { label: 'Proforma No', value: cleanField(quote.terms.proformaNo, '-') },
    { label: 'Date', value: cleanField(quote.terms.issueDate, '-') },
    { label: 'Validity Date', value: cleanField(quote.terms.validityDate, '-') },
    { label: 'Selected Incoterm', value: incotermLabel, accent: true },
  ];

  const metaRowHeight = 4.6;
  const metaBoxH = metaRows.length * metaRowHeight + 3;
  doc.setFillColor(...COLOR_SURFACE);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.rect(metaBoxX, metaBoxY, metaBoxW, metaBoxH, 'FD');

  metaRows.forEach((row, idx) => {
    const baselineY = metaBoxY + 4.3 + idx * metaRowHeight;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR_LABEL);
    doc.text(row.label, metaBoxX + 2.5, baselineY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...(row.accent ? COLOR_ACCENT : COLOR_NAVY));
    const truncated = (
      doc.splitTextToSize(row.value, metaBoxW - 30) as string[]
    )[0] ?? '-';
    doc.text(truncated, rightEdge - 2.5, baselineY, { align: 'right' });
  });

  const dividerY = Math.max(logoBottomY, metaBoxY + metaBoxH) + 3.5;
  doc.setDrawColor(...COLOR_RULE);
  doc.setLineWidth(0.35);
  doc.line(MARGIN_LEFT, dividerY, rightEdge, dividerY);

  return dividerY + 4;
}

function buildPartyLines(
  doc: jsPDF,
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
): { companyLines: string[]; detailLines: Array<{ label: string; lines: string[] }> } {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  const companyLines = doc.splitTextToSize(
    cleanField(profile.companyName, '-'),
    innerWidth,
  ) as string[];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);

  const cityCountry = [profile.city, profile.country]
    .map((p) => sanitizePdfText(p).trim())
    .filter(Boolean)
    .join(', ');

  const rawDetails: Array<[string, string]> = [
    ['Address', cleanField(profile.address, '-')],
    ['City / Country', cityCountry || '-'],
    ['Tax ID / VAT', cleanField(profile.taxId, '-')],
    ['Contact', cleanField(profile.contactName, '-')],
    ['Email', cleanField(profile.email, '-')],
    ['Phone', cleanField(profile.phone, '-')],
  ];

  const labelColW = 21;
  const valueWidth = Math.max(20, innerWidth - labelColW);

  const detailLines = rawDetails.map(([label, value]) => ({
    label,
    lines: doc.splitTextToSize(value, valueWidth) as string[],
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

  drawSectionBar(doc, x, y, width, headerH, title, COLOR_NAVY);

  let cursorY = y + headerH + 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_NAVY);
  doc.text(parsed.companyLines, x + 2.5, cursorY);
  cursorY += parsed.companyLines.length * 3.8 + 1.2;

  const labelColW = 21;
  for (const item of parsed.detailLines) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(...COLOR_LABEL);
    doc.text(`${item.label}:`, x + 2.5, cursorY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(...COLOR_TEXT);
    doc.text(item.lines, x + 2.5 + labelColW, cursorY);
    cursorY += item.lines.length * 3.4 + 0.6;
  }
}

function drawPartiesSection(doc: jsPDF, quote: Quote, startY: number): number {
  const gap = 6;
  const boxW = (CONTENT_WIDTH - gap) / 2; // 88mm
  const innerW = boxW - 5;

  const exporterData = buildPartyLines(doc, quote.exporter, innerW);
  const consigneeData = buildPartyLines(doc, quote.consignee, innerW);
  const boxH = Math.max(
    measurePartyHeight(exporterData),
    measurePartyHeight(consigneeData),
    36,
  );

  renderPartyBox(
    doc,
    MARGIN_LEFT,
    startY,
    boxW,
    boxH,
    'EXPORTER (SELLER)',
    exporterData,
  );
  renderPartyBox(
    doc,
    MARGIN_LEFT + boxW + gap,
    startY,
    boxW,
    boxH,
    'CONSIGNEE (BUYER)',
    consigneeData,
  );

  return startY + boxH + 4;
}

function drawCommercialTermsBox(
  doc: jsPDF,
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
  startY: number,
): number {
  const headerH = 6;
  const colW = CONTENT_WIDTH / 3;
  const cellPadX = 2.5;
  const cellInnerW = colW - cellPadX * 2;

  const location = sanitizePdfText(getIncotermLocation(quote, incoterm)).trim();
  const incotermValue = location ? `${incoterm} ${location}` : incoterm;

  const rows: Array<Array<{ label: string; value: string; accent?: boolean }>> = [
    [
      { label: 'Incoterms® 2020', value: incotermValue, accent: true },
      {
        label: 'Port of Loading',
        value: cleanField(quote.terms.portOfLoading, '-'),
      },
      {
        label: 'Port of Discharge',
        value: cleanField(quote.terms.portOfDischarge, '-'),
      },
    ],
    [
      {
        label: 'Country of Origin',
        value: cleanField(quote.terms.countryOfOrigin, '-'),
      },
      {
        label: 'Payment Terms',
        value: cleanField(quote.terms.paymentTerms, '-'),
      },
      {
        label: 'Estimated Lead Time',
        value: cleanField(quote.terms.leadTime, '-'),
      },
    ],
    [
      {
        label: 'Total Net Weight (kg)',
        value: `${formatNumber(safeNumber(result.totals.totalNetWeightKg), 2)} kg`,
      },
      {
        label: 'Total Gross Weight (kg)',
        value: `${formatNumber(safeNumber(result.totals.totalGrossWeightKg), 2)} kg`,
      },
      {
        label: 'Total Volume (CBM)',
        value: `${formatNumber(safeNumber(result.totals.totalCbm), 3)} CBM`,
      },
    ],
  ];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);

  const measuredRows = rows.map((row) => {
    const cells = row.map((cell) => ({
      ...cell,
      lines: doc.splitTextToSize(cell.value, cellInnerW) as string[],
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
    MARGIN_LEFT,
    startY,
    CONTENT_WIDTH,
    headerH,
    'COMMERCIAL TERMS & SHIPMENT DETAILS',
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

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(...COLOR_LABEL);
      doc.text(sanitizePdfText(cell.label), cellX + cellPadX, rowY + 3.2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...(cell.accent ? COLOR_ACCENT : COLOR_NAVY));
      doc.text(cell.lines, cellX + cellPadX, rowY + 6.7);
    });

    rowY += measured.height;
  });

  return startY + totalH + 5;
}

function drawProductTable(
  doc: jsPDF,
  rows: ReconciledLineRow[],
  exwSubtotal: number,
  currency: Currency,
  startY: number,
): number {
  const bodyRows: RowInput[] =
    rows.length > 0
      ? rows.map((row) => [
          String(row.itemNo),
          row.description,
          row.hsCode,
          formatNumber(row.quantity, Number.isInteger(row.quantity) ? 0 : 2),
          row.unit,
          formatUnitPriceIso(row, currency),
          moneyIso(row.totalAmount, currency),
        ])
      : [
          [
            '-',
            'No product line items specified',
            '-',
            '-',
            '-',
            moneyIso(0, currency),
            moneyIso(0, currency),
          ],
        ];

  autoTable(doc, {
    startY,
    head: [
      [
        'Item No',
        'Description',
        'HS Code',
        'Quantity',
        'Unit',
        'Unit Price',
        'Total Amount',
      ],
    ],
    body: bodyRows,
    foot: [
      [
        {
          content: 'Goods Subtotal (EXW basis)',
          colSpan: 6,
          styles: { halign: 'right', fontStyle: 'bold' },
        },
        {
          content: moneyIso(exwSubtotal, currency),
          styles: { halign: 'right', fontStyle: 'bold' },
        },
      ],
    ],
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
      font: 'helvetica',
      fontSize: 7.5,
      textColor: COLOR_TEXT,
      cellPadding: { top: 2.3, right: 2.2, bottom: 2.3, left: 2.2 },
      lineColor: COLOR_RULE,
      lineWidth: 0.2,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: COLOR_NAVY,
      textColor: COLOR_WHITE,
      fontStyle: 'bold',
      fontSize: 7.5,
      cellPadding: { top: 2.8, right: 2.2, bottom: 2.8, left: 2.2 },
    },
    alternateRowStyles: {
      fillColor: COLOR_SURFACE,
    },
    footStyles: {
      fillColor: COLOR_SUBTOTAL_BG,
      textColor: COLOR_NAVY,
      fontStyle: 'bold',
      fontSize: 8,
      lineColor: COLOR_BORDER,
      lineWidth: 0.25,
      cellPadding: { top: 2.6, right: 2.2, bottom: 2.6, left: 2.2 },
    },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      1: { cellWidth: 58, halign: 'left' },
      2: { cellWidth: 26, halign: 'left' },
      3: { cellWidth: 18, halign: 'right' },
      4: { cellWidth: 14, halign: 'center' },
      5: { cellWidth: 26, halign: 'right' },
      6: { cellWidth: 28, halign: 'right' },
    },
  });

  return getLastTableFinalY(doc, startY) + 5;
}

function drawFinancialSummarySection(
  doc: jsPDF,
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
  exwSubtotal: number,
  charges: ChargeLine[],
  grandTotal: number,
  startY: number,
): number {
  const currency = result.quoteCurrency;
  const location = sanitizePdfText(getIncotermLocation(quote, incoterm)).trim();
  const grandTotalLabel = location
    ? `GRAND TOTAL (${incoterm} ${location})`
    : `GRAND TOTAL (${incoterm})`;

  const leftCardW = 74;
  const summaryW = 102;
  const summaryX = MARGIN_LEFT + CONTENT_WIDTH - summaryW;

  // Pre-measure left Incoterms 2020 summary card so EXW cards never collide with page footer
  const breakdown = result.incoterms[incoterm];
  const transportLabel =
    TRANSPORT_MODE_LABELS[quote.logistics.transportMode] ?? 'Sea Freight';
  const riskNote = sanitizePdfText(INCOTERM_META[incoterm].riskNote);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  const riskLines = doc.splitTextToSize(riskNote, leftCardW - 5) as string[];
  const leftCardH = Math.max(30, 20 + riskLines.length * 3.1 + 3);

  // Estimate height so the left card and right summary stay together cleanly
  const estimatedSummaryH = 7 + (1 + charges.length) * 6.4 + 9 + 11;
  const y = ensureSpace(doc, startY, Math.max(estimatedSummaryH, leftCardH + 4));

  doc.setFillColor(...COLOR_SURFACE);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.rect(MARGIN_LEFT, y, leftCardW, leftCardH, 'FD');

  drawSectionBar(
    doc,
    MARGIN_LEFT,
    y,
    leftCardW,
    5.8,
    'SHIPMENT & INCOTERMS® SUMMARY',
    COLOR_ACCENT,
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLOR_NAVY);
  doc.text(`Mode: ${transportLabel}`, MARGIN_LEFT + 2.5, y + 10);
  doc.text(
    `Currency: ${currency}`,
    MARGIN_LEFT + leftCardW - 2.5,
    y + 10,
    { align: 'right' },
  );

  const { hasMixedUnits, singleUnit } = getUnitSummary(result.lineItems);
  const totalUnits = safeNumber(result.totals.totalUnits);
  const totalUnitsStr = formatNumber(
    totalUnits,
    Number.isInteger(totalUnits) ? 0 : 2,
  );

  let leftQtyText: string;
  let rightPriceText: string;
  if (hasMixedUnits) {
    leftQtyText = `Line Items: ${result.lineItems.length} SKUs`;
    rightPriceText = `Total Qty: ${totalUnitsStr} (mixed)`;
  } else if (singleUnit) {
    const unitLabel = sanitizePdfText(UNIT_LABELS[singleUnit] ?? singleUnit);
    leftQtyText = `Total Qty: ${totalUnitsStr} ${unitLabel}`;
    rightPriceText = `Avg. Price: ${moneyIso(breakdown.unitSellingPrice, currency)}/${unitLabel}`;
  } else {
    leftQtyText = 'Total Units: 0';
    rightPriceText = `Unit Price: ${moneyIso(0, currency)}`;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR_MUTED);
  doc.text(leftQtyText, MARGIN_LEFT + 2.5, y + 14.3);
  doc.text(rightPriceText, MARGIN_LEFT + leftCardW - 2.5, y + 14.3, {
    align: 'right',
  });

  doc.setDrawColor(...COLOR_RULE);
  doc.setLineWidth(0.2);
  doc.line(MARGIN_LEFT + 2.5, y + 16.5, MARGIN_LEFT + leftCardW - 2.5, y + 16.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...COLOR_MUTED);
  doc.text(riskLines, MARGIN_LEFT + 2.5, y + 20.2);

  // Right: Financial Summary autoTable
  const summaryBody: RowInput[] = [
    ['Goods Subtotal (EXW basis)', moneyIso(exwSubtotal, currency)],
    ...charges.map((line) => [
      sanitizePdfText(line.label),
      moneyIso(line.amount, currency),
    ]),
  ];

  autoTable(doc, {
    startY: y,
    margin: {
      left: summaryX,
      right: MARGIN_RIGHT,
      top: 16,
      bottom: 20,
    },
    tableWidth: summaryW,
    head: [[`FINANCIAL SUMMARY (${currency})`, 'Amount']],
    body: summaryBody,
    foot: [[grandTotalLabel, moneyIso(grandTotal, currency)]],
    theme: 'grid',
    showHead: 'firstPage',
    showFoot: 'lastPage',
    styles: {
      font: 'helvetica',
      fontSize: 7.4,
      textColor: COLOR_TEXT,
      lineColor: COLOR_RULE,
      lineWidth: 0.2,
      cellPadding: { top: 2.1, right: 2.5, bottom: 2.1, left: 2.5 },
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: COLOR_NAVY,
      textColor: COLOR_WHITE,
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    bodyStyles: {
      fillColor: COLOR_WHITE,
    },
    alternateRowStyles: {
      fillColor: COLOR_SURFACE,
    },
    footStyles: {
      fillColor: COLOR_NAVY,
      textColor: COLOR_WHITE,
      fontStyle: 'bold',
      fontSize: 8.5,
      cellPadding: { top: 2.8, right: 2.5, bottom: 2.8, left: 2.5 },
    },
    columnStyles: {
      0: { cellWidth: 68, halign: 'left' },
      1: { cellWidth: 34, halign: 'right' },
    },
  });

  const summaryEndY = getLastTableFinalY(doc, y + 30);

  // Reconciliation disclaimer note below summary
  const noteText =
    incoterm === 'EXW'
      ? 'Note: All prices reflect EXW commercial basis (incl. export packaging & profit factor) per Incoterms® 2020. Unit prices display up to 4 decimals where required for line-total accuracy.'
      : 'Note: Product unit prices reflect EXW commercial basis (incl. export packaging & profit factor). Delivery, freight, insurance & duties are itemized separately to reconcile exactly with the selected Incoterms® 2020 total. Unit prices display up to 4 decimals where required for line-total accuracy.';

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.6);
  doc.setTextColor(...COLOR_LABEL);
  const noteLines = doc.splitTextToSize(noteText, summaryW) as string[];
  doc.text(noteLines, summaryX, summaryEndY + 3.5);
  const summarySectionEnd = summaryEndY + 3.5 + noteLines.length * 2.9;

  return Math.max(y + leftCardH, summarySectionEnd) + 5;
}

function drawNotesSection(
  doc: jsPDF,
  quote: Quote,
  startY: number,
): number {
  const rawNotes = sanitizePdfText(quote.terms.notes ?? '').trim();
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
    head: [['NOTES & SPECIAL TERMS']],
    body: [[rawNotes]],
    theme: 'grid',
    showHead: 'everyPage',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      textColor: COLOR_TEXT,
      lineColor: COLOR_BORDER,
      lineWidth: 0.25,
      fillColor: COLOR_SURFACE,
      cellPadding: { top: 2.5, right: 3, bottom: 2.5, left: 3 },
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: COLOR_MUTED,
      textColor: COLOR_WHITE,
      fontStyle: 'bold',
      fontSize: 7.5,
      cellPadding: { top: 1.8, right: 2.5, bottom: 1.8, left: 2.5 },
    },
  });

  return getLastTableFinalY(doc, y + 18) + 5;
}

function drawBankAndSignatureBlock(
  doc: jsPDF,
  quote: Quote,
  startY: number,
): void {
  const gap = 6;
  const boxW = (CONTENT_WIDTH - gap) / 2; // 88mm
  const headerH = 6;
  const labelW = 24;
  const valMaxW = boxW - labelW - 5;

  const bankFields: Array<[string, string]> = [
    ['Bank Name', cleanField(quote.exporter.bankName, '-')],
    ['Account Holder', cleanField(quote.exporter.accountHolder || quote.exporter.companyName, '-')],
    ['IBAN', cleanField(quote.exporter.iban, '-')],
    ['SWIFT / BIC', cleanField(quote.exporter.swiftBic, '-')],
  ];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.3);
  const measuredBankFields = bankFields.map(([label, value]) => ({
    label,
    lines: (doc.splitTextToSize(value, valMaxW) as string[]).slice(0, 2),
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

  // Left: Seller Bank Details
  doc.setFillColor(...COLOR_SURFACE);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.rect(MARGIN_LEFT, y, boxW, boxH, 'FD');

  drawSectionBar(doc, MARGIN_LEFT, y, boxW, headerH, 'SELLER BANK DETAILS', COLOR_NAVY);

  let bankY = y + headerH + 4.8;
  for (const field of measuredBankFields) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(...COLOR_LABEL);
    doc.text(`${field.label}:`, MARGIN_LEFT + 2.5, bankY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(...COLOR_NAVY);
    doc.text(field.lines, MARGIN_LEFT + 2.5 + labelW, bankY);
    bankY += field.lines.length * 3.6 + 2.8;
  }

  // Right: Authorized Signature & Stamp
  const sigX = MARGIN_LEFT + boxW + gap;
  doc.setFillColor(...COLOR_WHITE);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.rect(sigX, y, boxW, boxH, 'FD');

  drawSectionBar(
    doc,
    sigX,
    y,
    boxW,
    headerH,
    'AUTHORIZED SIGNATURE & STAMP',
    COLOR_NAVY,
  );

  const companyName = cleanField(quote.exporter.companyName, '-');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...COLOR_NAVY);
  const companyLines = (
    doc.splitTextToSize(companyName, boxW - 5) as string[]
  ).slice(0, 2);
  doc.text(companyLines, sigX + 2.5, y + headerH + 4.8);

  const sigLineY = y + boxH - 12.5;
  doc.setDrawColor(...COLOR_MUTED);
  doc.setLineWidth(0.3);
  doc.line(sigX + 6, sigLineY, sigX + boxW - 6, sigLineY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR_LABEL);
  doc.text('Authorized Signature & Company Stamp', sigX + boxW / 2, sigLineY + 4, {
    align: 'center',
  });

  const sigDate = cleanField(quote.terms.issueDate, '____________');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...COLOR_MUTED);
  doc.text(`Date: ${sigDate}`, sigX + boxW / 2, sigLineY + 8.5, {
    align: 'center',
  });
}

function drawPageChrome(doc: jsPDF): void {
  const totalPages = doc.getNumberOfPages();

  for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
    doc.setPage(pageNum);

    // Top corporate accent bar
    doc.setFillColor(...COLOR_ACCENT);
    doc.rect(0, 0, PAGE_WIDTH, pageNum === 1 ? 4 : 2.2, 'F');

    // Bottom footer rule and metadata
    const ruleY = PAGE_HEIGHT - 13;
    doc.setDrawColor(...COLOR_RULE);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_LEFT, ruleY, PAGE_WIDTH - MARGIN_RIGHT, ruleY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...COLOR_LABEL);
    doc.text(
      'Generated with Incoterms® 2020 & Landed Cost Engine',
      MARGIN_LEFT,
      PAGE_HEIGHT - 8.5,
    );
    doc.text(
      `Page ${pageNum} of ${totalPages}`,
      PAGE_WIDTH - MARGIN_RIGHT,
      PAGE_HEIGHT - 8.5,
      { align: 'right' },
    );
  }
}

/**
 * Builds and returns a corporate-grade English Proforma Invoice jsPDF instance
 * reconciled to the exact cent with the selected Incoterms® 2020 total.
 */
export function buildProformaPdfDoc(
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const { rows, exwSubtotal, charges, grandTotal } = buildReconciledFinancials(
    quote,
    result,
    incoterm,
  );

  let cursorY = drawHeader(doc, quote, incoterm);
  cursorY = drawPartiesSection(doc, quote, cursorY);
  cursorY = drawCommercialTermsBox(doc, quote, result, incoterm, cursorY);
  cursorY = drawProductTable(
    doc,
    rows,
    exwSubtotal,
    result.quoteCurrency,
    cursorY,
  );
  cursorY = drawFinancialSummarySection(
    doc,
    quote,
    result,
    incoterm,
    exwSubtotal,
    charges,
    grandTotal,
    cursorY,
  );
  cursorY = drawNotesSection(doc, quote, cursorY);
  drawBankAndSignatureBlock(doc, quote, cursorY);

  drawPageChrome(doc);

  return doc;
}

/**
 * Builds and triggers a browser download of the English Proforma Invoice PDF.
 */
export function generateProformaPdf(
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
): void {
  const doc = buildProformaPdfDoc(quote, result, incoterm);
  const safeProformaNo =
    sanitizePdfText(quote.terms.proformaNo || 'Draft')
      .replace(/[^A-Za-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Draft';
  doc.save(`Proforma_${safeProformaNo}_${incoterm}.pdf`);
}
