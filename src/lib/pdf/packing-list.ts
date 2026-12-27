import type { jsPDF } from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import type { Incoterm, Quote, QuoteCalculationResult } from '@/types/trade';
import { UNIT_LABELS, formatNumber, getIncotermLocation } from '../format';
import {
  COLOR_ACCENT,
  COLOR_BORDER,
  COLOR_LABEL,
  COLOR_NAVY,
  COLOR_RULE,
  COLOR_SUBTOTAL_BG,
  COLOR_SURFACE,
  COLOR_TEXT,
  COLOR_WHITE,
  CONTENT_WIDTH,
  FOOTER_BLOCK_MIN_HEIGHT,
  MARGIN_LEFT,
  MARGIN_RIGHT,
  PACKAGE_TYPE_LABELS,
  TRANSPORT_MODE_LABELS,
  cleanField,
  createA4PdfDoc,
  deriveDocumentNo,
  drawCommercialTermsBox,
  drawHeader,
  drawNotesSection,
  drawPageChrome,
  drawPartiesSection,
  drawSectionBar,
  drawSignatureBox,
  ensureSpace,
  getLastTableFinalY,
  safeFilenamePart,
  safeNumber,
  sanitizePdfText,
} from './shared';

interface HsSummaryEntry {
  hsCode: string;
  skuCount: number;
  packages: number;
  netWeightKg: number;
  grossWeightKg: number;
  totalCbm: number;
}

/**
 * Builds an English Packing List PDF containing package breakdowns, shipping marks,
 * dimensions, net/gross weights, CBM, and HS Code summary (no commercial prices).
 */
export function buildPackingListPdfDoc(
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
): jsPDF {
  const doc = createA4PdfDoc();

  const packingListNo =
    quote.terms.packingListNo?.trim() ||
    deriveDocumentNo(quote.terms.proformaNo, 'packing-list');
  const docDate = quote.terms.invoiceDate?.trim() || quote.terms.issueDate;
  const refNo = quote.terms.invoiceNo?.trim() || quote.terms.proformaNo;
  const location = sanitizePdfText(getIncotermLocation(quote, incoterm)).trim();
  const incotermLabel = location ? `${incoterm} ${location}` : incoterm;

  let cursorY = drawHeader(doc, quote, {
    title: 'PACKING LIST',
    subtitle: 'Shipment Weight, Volume & Package Breakdown',
    metaRows: [
      { label: 'Packing List No', value: cleanField(packingListNo, '-') },
      { label: 'Date', value: cleanField(docDate, '-') },
      { label: 'Invoice / PI Ref.', value: cleanField(refNo, '-') },
      { label: 'Selected Incoterm', value: incotermLabel, accent: true },
    ],
  });
  cursorY = drawPartiesSection(doc, quote, cursorY);
  cursorY = drawCommercialTermsBox(doc, quote, result, incoterm, cursorY);

  const calcById = new Map(result.lineItems.map((item) => [item.id, item]));
  let totalPackages = 0;
  const hsMap = new Map<string, HsSummaryEntry>();

  const bodyRows: RowInput[] =
    quote.products.length > 0
      ? quote.products.map((product, idx) => {
          const calc = calcById.get(product.id);
          const qty = safeNumber(calc?.quantity ?? product.quantity);
          const unitLabel = sanitizePdfText(
            UNIT_LABELS[product.unit] ?? product.unit,
          );
          const netKg = safeNumber(
            calc?.netWeightKg ?? qty * safeNumber(product.unitNetWeightKg),
          );
          const grossKg = safeNumber(
            calc?.grossWeightKg ?? qty * safeNumber(product.unitGrossWeightKg),
          );
          const cbm = safeNumber(calc?.totalCbm ?? product.totalCbm);

          const pkgCount =
            typeof product.packageCount === 'number' &&
            Number.isFinite(product.packageCount) &&
            product.packageCount > 0
              ? Math.round(product.packageCount)
              : 0;
          totalPackages += pkgCount;

          const pkgLabel =
            pkgCount > 0
              ? `${pkgCount} ${
                  product.packageType
                    ? PACKAGE_TYPE_LABELS[product.packageType] ?? 'Pkg'
                    : 'Pkg'
                }`
              : '-';

          const marks = sanitizePdfText(product.shippingMarks ?? '').trim();
          const desc = marks
            ? `${cleanField(product.name, `Item ${idx + 1}`)}\nMarks: ${marks}`
            : cleanField(product.name, `Item ${idx + 1}`);

          const hsKey = cleanField(product.hsCode, 'Unspecified');
          const existing = hsMap.get(hsKey);
          if (existing) {
            existing.skuCount += 1;
            existing.packages += pkgCount;
            existing.netWeightKg += netKg;
            existing.grossWeightKg += grossKg;
            existing.totalCbm += cbm;
          } else {
            hsMap.set(hsKey, {
              hsCode: hsKey,
              skuCount: 1,
              packages: pkgCount,
              netWeightKg: netKg,
              grossWeightKg: grossKg,
              totalCbm: cbm,
            });
          }

          return [
            String(idx + 1),
            desc,
            cleanField(product.hsCode, '-'),
            `${formatNumber(qty, Number.isInteger(qty) ? 0 : 2)} ${unitLabel}`,
            pkgLabel,
            cleanField(product.packageDimensionsCm, '-'),
            formatNumber(netKg, 2),
            formatNumber(grossKg, 2),
            formatNumber(cbm, 3),
          ];
        })
      : [
          [
            '-',
            'No product line items specified',
            '-',
            '0',
            '-',
            '-',
            '0.00',
            '0.00',
            '0.000',
          ],
        ];

  const totalUnits = safeNumber(result.totals.totalUnits);
  const totalNetKg = safeNumber(result.totals.totalNetWeightKg);
  const totalGrossKg = safeNumber(result.totals.totalGrossWeightKg);
  const totalCbm = safeNumber(result.totals.totalCbm);

  autoTable(doc, {
    startY: cursorY,
    head: [
      [
        'Item',
        'Description & Marks',
        'HS Code',
        'Quantity',
        'Packages',
        'Dims (cm)',
        'Net (kg)',
        'Gross (kg)',
        'CBM',
      ],
    ],
    body: bodyRows,
    foot: [
      [
        {
          content: 'TOTAL',
          colSpan: 3,
          styles: { halign: 'right', fontStyle: 'bold' },
        },
        {
          content: formatNumber(totalUnits, Number.isInteger(totalUnits) ? 0 : 2),
          styles: { halign: 'right', fontStyle: 'bold' },
        },
        {
          content: totalPackages > 0 ? String(totalPackages) : '-',
          styles: { halign: 'center', fontStyle: 'bold' },
        },
        { content: '-', styles: { halign: 'center' } },
        {
          content: formatNumber(totalNetKg, 2),
          styles: { halign: 'right', fontStyle: 'bold' },
        },
        {
          content: formatNumber(totalGrossKg, 2),
          styles: { halign: 'right', fontStyle: 'bold' },
        },
        {
          content: formatNumber(totalCbm, 3),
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
      fontSize: 7.2,
      textColor: COLOR_TEXT,
      cellPadding: { top: 2.2, right: 1.8, bottom: 2.2, left: 1.8 },
      lineColor: COLOR_RULE,
      lineWidth: 0.2,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: COLOR_NAVY,
      textColor: COLOR_WHITE,
      fontStyle: 'bold',
      fontSize: 7.1,
      cellPadding: { top: 2.6, right: 1.8, bottom: 2.6, left: 1.8 },
    },
    alternateRowStyles: {
      fillColor: COLOR_SURFACE,
    },
    footStyles: {
      fillColor: COLOR_SUBTOTAL_BG,
      textColor: COLOR_NAVY,
      fontStyle: 'bold',
      fontSize: 7.4,
      lineColor: COLOR_BORDER,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 48, halign: 'left' },
      2: { cellWidth: 24, halign: 'left' },
      3: { cellWidth: 18, halign: 'right' },
      4: { cellWidth: 22, halign: 'center' },
      5: { cellWidth: 18, halign: 'center' },
      6: { cellWidth: 14, halign: 'right' },
      7: { cellWidth: 14, halign: 'right' },
      8: { cellWidth: 14, halign: 'right' },
    },
  });

  cursorY = getLastTableFinalY(doc, cursorY) + 5;

  // HS Code Summary Table
  if (hsMap.size > 0) {
    const hsEntries = Array.from(hsMap.values());
    const hsRows: RowInput[] = hsEntries.map((entry) => [
      entry.hsCode,
      String(entry.skuCount),
      entry.packages > 0 ? String(entry.packages) : '-',
      `${formatNumber(entry.netWeightKg, 2)} kg`,
      `${formatNumber(entry.grossWeightKg, 2)} kg`,
      `${formatNumber(entry.totalCbm, 3)} CBM`,
    ]);

    autoTable(doc, {
      startY: ensureSpace(doc, cursorY, 20 + hsRows.length * 6),
      margin: {
        left: MARGIN_LEFT,
        right: MARGIN_RIGHT,
        top: 16,
        bottom: 20,
      },
      tableWidth: CONTENT_WIDTH,
      head: [
        [
          'HS CODE SUMMARY',
          'SKUs',
          'Packages',
          'Net Weight',
          'Gross Weight',
          'Volume',
        ],
      ],
      body: hsRows,
      theme: 'grid',
      showHead: 'everyPage',
      styles: {
        font: 'helvetica',
        fontSize: 7.3,
        textColor: COLOR_TEXT,
        lineColor: COLOR_RULE,
        lineWidth: 0.2,
        cellPadding: { top: 2, right: 2.2, bottom: 2, left: 2.2 },
      },
      headStyles: {
        fillColor: COLOR_ACCENT,
        textColor: COLOR_WHITE,
        fontStyle: 'bold',
        fontSize: 7.3,
      },
      alternateRowStyles: {
        fillColor: COLOR_SURFACE,
      },
      columnStyles: {
        0: { cellWidth: 62, halign: 'left' },
        1: { cellWidth: 18, halign: 'center' },
        2: { cellWidth: 22, halign: 'center' },
        3: { cellWidth: 26, halign: 'right' },
        4: { cellWidth: 28, halign: 'right' },
        5: { cellWidth: 26, halign: 'right' },
      },
    });

    cursorY = getLastTableFinalY(doc, cursorY) + 5;
  }

  cursorY = drawNotesSection(doc, quote, cursorY);

  // Bottom 2-column Packing Summary & Signature Block
  const gap = 6;
  const boxW = (CONTENT_WIDTH - gap) / 2;
  const boxH = 44;
  const y = ensureSpace(doc, cursorY, FOOTER_BLOCK_MIN_HEIGHT);

  doc.setFillColor(...COLOR_SURFACE);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.rect(MARGIN_LEFT, y, boxW, boxH, 'FD');

  drawSectionBar(
    doc,
    MARGIN_LEFT,
    y,
    boxW,
    6,
    'PACKING & SHIPMENT SUMMARY',
    COLOR_NAVY,
  );

  const summaryPairs: Array<[string, string]> = [
    ['Total SKUs', String(quote.products.length)],
    ['Total Packages', totalPackages > 0 ? String(totalPackages) : '-'],
    ['Total Net Weight', `${formatNumber(totalNetKg, 2)} kg`],
    ['Total Gross Weight', `${formatNumber(totalGrossKg, 2)} kg`],
    ['Total Volume (CBM)', `${formatNumber(totalCbm, 3)} CBM`],
    [
      'Transport Mode',
      TRANSPORT_MODE_LABELS[quote.logistics.transportMode] ?? 'Sea Freight',
    ],
  ];

  let sumY = y + 11.2;
  for (const [label, value] of summaryPairs) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...COLOR_LABEL);
    doc.text(`${label}:`, MARGIN_LEFT + 2.5, sumY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...COLOR_NAVY);
    doc.text(value, MARGIN_LEFT + boxW - 2.5, sumY, { align: 'right' });
    sumY += 5.2;
  }

  drawSignatureBox(doc, quote, MARGIN_LEFT + boxW + gap, y, boxW, boxH);
  drawPageChrome(doc);

  return doc;
}

export function generatePackingListPdf(
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
): void {
  const doc = buildPackingListPdfDoc(quote, result, incoterm);
  const packingListNo =
    quote.terms.packingListNo?.trim() ||
    deriveDocumentNo(quote.terms.proformaNo, 'packing-list');
  doc.save(`Packing_List_${safeFilenamePart(packingListNo)}_${incoterm}.pdf`);
}
