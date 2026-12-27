import type { jsPDF } from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import type {
  Incoterm,
  PdfLanguage,
  Quote,
  QuoteCalculationResult,
} from '@/types/trade';
import { formatNumber, getIncotermLocation } from '../format';
import { loadUnicodePdfFonts } from './fonts';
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
  applyColumnAlignmentToHeadAndFoot,
  cleanCtxField,
  createA4PdfDoc,
  createRenderContext,
  deriveDocumentNo,
  drawCommercialTermsBox,
  drawHeader,
  drawNotesSection,
  drawPageChrome,
  drawPartiesSection,
  drawSectionBar,
  drawSignatureBox,
  ensureSpace,
  formatPdfText,
  formatTableCellText,
  getLastTableFinalY,
  safeFilenamePart,
  safeNumber,
  setPdfFont,
  type PdfRenderOptions,
} from './shared';

interface HsSummaryEntry {
  hsCode: string;
  skuCount: number;
  packages: number;
  netWeightKg: number;
  grossWeightKg: number;
  totalCbm: number;
}

export function buildPackingListPdfDoc(
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
  options?: PdfRenderOptions,
): jsPDF {
  const doc = createA4PdfDoc();
  const ctx = createRenderContext(doc, options);
  const t = ctx.t;

  const packingListNo =
    quote.terms.packingListNo?.trim() ||
    deriveDocumentNo(quote.terms.proformaNo, 'packing-list');
  const docDate = quote.terms.invoiceDate?.trim() || quote.terms.issueDate;
  const refNo = quote.terms.invoiceNo?.trim() || quote.terms.proformaNo;
  const location = getIncotermLocation(quote, incoterm).trim();
  const incotermLabel = location ? `${incoterm} ${location}` : incoterm;

  let cursorY = drawHeader(doc, ctx, quote, {
    title: t.packingListTitle,
    subtitle: t.packingListSubtitle,
    metaRows: [
      { label: t.packingListNo, value: cleanCtxField(ctx, packingListNo, '-') },
      { label: t.date, value: cleanCtxField(ctx, docDate, '-') },
      { label: t.invoicePiRef, value: cleanCtxField(ctx, refNo, '-') },
      { label: t.selectedIncoterm, value: incotermLabel, accent: true },
    ],
  });
  cursorY = drawPartiesSection(doc, ctx, quote, cursorY);
  cursorY = drawCommercialTermsBox(doc, ctx, quote, result, incoterm, cursorY);

  const calcById = new Map(result.lineItems.map((item) => [item.id, item]));
  let totalPackages = 0;
  const hsMap = new Map<string, HsSummaryEntry>();

  const ltrBodyRows: string[][] =
    quote.products.length > 0
      ? quote.products.map((product, idx) => {
          const calc = calcById.get(product.id);
          const qty = safeNumber(calc?.quantity ?? product.quantity);
          const unitLabel = t.units[product.unit] ?? product.unit;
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

          const resolvedPkgType = product.packageType ?? 'carton';
          const pkgLabel =
            pkgCount > 0
              ? `${pkgCount} ${t.packages[resolvedPkgType] ?? t.packages.carton}`
              : '-';

          const marks = cleanCtxField(ctx, product.shippingMarks, '');
          const name = cleanCtxField(ctx, product.name, `Item ${idx + 1}`);
          const desc = marks ? `${name}\n${t.marksPrefix}: ${marks}` : name;

          const hsKey = cleanCtxField(ctx, product.hsCode, 'Unspecified');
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
            formatTableCellText(doc, ctx, desc, 48, 3.6, 7.1, 'normal'),
            formatTableCellText(
              doc,
              ctx,
              cleanCtxField(ctx, product.hsCode, '-'),
              24,
              3.6,
              7.1,
              'normal',
            ),
            formatTableCellText(
              doc,
              ctx,
              `${formatNumber(qty, Number.isInteger(qty) ? 0 : 2)} ${unitLabel}`,
              18,
              3.6,
              7.1,
              'normal',
            ),
            formatTableCellText(doc, ctx, pkgLabel, 22, 3.6, 7.1, 'normal'),
            formatTableCellText(
              doc,
              ctx,
              cleanCtxField(ctx, product.packageDimensionsCm, '-'),
              18,
              3.6,
              7.1,
              'normal',
            ),
            formatNumber(netKg, 2),
            formatNumber(grossKg, 2),
            formatNumber(cbm, 3),
          ];
        })
      : [
          [
            '-',
            formatTableCellText(doc, ctx, t.noLineItems, 48, 3.6, 7.1, 'normal'),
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

  const plHeaderWidths = [10, 48, 24, 18, 22, 18, 14, 14, 14];
  const ltrHeaders = [
    t.plItem,
    t.plDescriptionMarks,
    t.hsCode,
    t.quantity,
    t.plPackages,
    t.plDimsCm,
    t.plNetKg,
    t.plGrossKg,
    t.plCbm,
  ].map((h, i) => formatTableCellText(doc, ctx, h, plHeaderWidths[i], 3.6, 7, 'bold'));

  const headRow = ctx.isRtl ? [...ltrHeaders].reverse() : ltrHeaders;
  const bodyRows: RowInput[] = ctx.isRtl
    ? ltrBodyRows.map((r) => [...r].reverse())
    : ltrBodyRows;

  const footRow: RowInput = ctx.isRtl
    ? [
        { content: formatNumber(totalCbm, 3), styles: { halign: 'left', fontStyle: 'bold' } },
        { content: formatNumber(totalGrossKg, 2), styles: { halign: 'left', fontStyle: 'bold' } },
        { content: formatNumber(totalNetKg, 2), styles: { halign: 'left', fontStyle: 'bold' } },
        { content: '-', styles: { halign: 'center' } },
        { content: totalPackages > 0 ? String(totalPackages) : '-', styles: { halign: 'center', fontStyle: 'bold' } },
        { content: formatNumber(totalUnits, Number.isInteger(totalUnits) ? 0 : 2), styles: { halign: 'left', fontStyle: 'bold' } },
        { content: formatPdfText(doc, ctx, t.plTotal), colSpan: 3, styles: { halign: 'left', fontStyle: 'bold' } },
      ]
    : [
        { content: formatPdfText(doc, ctx, t.plTotal), colSpan: 3, styles: { halign: 'right', fontStyle: 'bold' } },
        { content: formatNumber(totalUnits, Number.isInteger(totalUnits) ? 0 : 2), styles: { halign: 'right', fontStyle: 'bold' } },
        { content: totalPackages > 0 ? String(totalPackages) : '-', styles: { halign: 'center', fontStyle: 'bold' } },
        { content: '-', styles: { halign: 'center' } },
        { content: formatNumber(totalNetKg, 2), styles: { halign: 'right', fontStyle: 'bold' } },
        { content: formatNumber(totalGrossKg, 2), styles: { halign: 'right', fontStyle: 'bold' } },
        { content: formatNumber(totalCbm, 3), styles: { halign: 'right', fontStyle: 'bold' } },
      ];

  const colStyles: Record<number, { cellWidth: number; halign: 'left' | 'center' | 'right' }> =
    ctx.isRtl
      ? {
          0: { cellWidth: 14, halign: 'left' },
          1: { cellWidth: 14, halign: 'left' },
          2: { cellWidth: 14, halign: 'left' },
          3: { cellWidth: 18, halign: 'center' },
          4: { cellWidth: 22, halign: 'center' },
          5: { cellWidth: 18, halign: 'left' },
          6: { cellWidth: 24, halign: 'right' },
          7: { cellWidth: 48, halign: 'right' },
          8: { cellWidth: 10, halign: 'center' },
        }
      : {
          0: { cellWidth: 10, halign: 'center' },
          1: { cellWidth: 48, halign: 'left' },
          2: { cellWidth: 24, halign: 'left' },
          3: { cellWidth: 18, halign: 'right' },
          4: { cellWidth: 22, halign: 'center' },
          5: { cellWidth: 18, halign: 'center' },
          6: { cellWidth: 14, halign: 'right' },
          7: { cellWidth: 14, halign: 'right' },
          8: { cellWidth: 14, halign: 'right' },
        };

  autoTable(doc, {
    startY: cursorY,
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
      fontSize: 7.1,
      textColor: COLOR_TEXT,
      cellPadding: { top: 2.2, right: 1.8, bottom: 2.2, left: 1.8 },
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
      fontSize: 7,
      cellPadding: { top: 2.6, right: 1.8, bottom: 2.6, left: 1.8 },
    },
    alternateRowStyles: {
      fillColor: COLOR_SURFACE,
    },
    footStyles: {
      font: ctx.fontFamily,
      fillColor: COLOR_SUBTOTAL_BG,
      textColor: COLOR_NAVY,
      fontStyle: 'bold',
      fontSize: 7.3,
      lineColor: COLOR_BORDER,
      lineWidth: 0.25,
    },
    columnStyles: colStyles,
    didParseCell: applyColumnAlignmentToHeadAndFoot(colStyles),
  });

  cursorY = getLastTableFinalY(doc, cursorY) + 5;

  if (hsMap.size > 0) {
    const hsEntries = Array.from(hsMap.values());
    const hsHeaderWidths = [62, 18, 22, 26, 28, 26];
    const ltrHsHeaders = [
      t.hsSummaryTitle,
      t.hsSkus,
      t.hsPackages,
      t.hsNetWeight,
      t.hsGrossWeight,
      t.hsVolume,
    ].map((h, i) => formatTableCellText(doc, ctx, h, hsHeaderWidths[i], 4.4, 7.2, 'bold'));
    const ltrHsRows = hsEntries.map((entry) => [
      formatTableCellText(doc, ctx, entry.hsCode, 62, 4.4, 7.2, 'normal'),
      String(entry.skuCount),
      entry.packages > 0 ? String(entry.packages) : '-',
      `${formatNumber(entry.netWeightKg, 2)} kg`,
      `${formatNumber(entry.grossWeightKg, 2)} kg`,
      `${formatNumber(entry.totalCbm, 3)} CBM`,
    ]);

    const hsColumnStyles: Record<
      number,
      { cellWidth: number; halign: 'left' | 'center' | 'right' }
    > = ctx.isRtl
      ? {
          0: { cellWidth: 26, halign: 'left' },
          1: { cellWidth: 28, halign: 'left' },
          2: { cellWidth: 26, halign: 'left' },
          3: { cellWidth: 22, halign: 'center' },
          4: { cellWidth: 18, halign: 'center' },
          5: { cellWidth: 62, halign: 'right' },
        }
      : {
          0: { cellWidth: 62, halign: 'left' },
          1: { cellWidth: 18, halign: 'center' },
          2: { cellWidth: 22, halign: 'center' },
          3: { cellWidth: 26, halign: 'right' },
          4: { cellWidth: 28, halign: 'right' },
          5: { cellWidth: 26, halign: 'right' },
        };

    autoTable(doc, {
      startY: ensureSpace(doc, cursorY, 20 + ltrHsRows.length * 6),
      margin: {
        left: MARGIN_LEFT,
        right: MARGIN_RIGHT,
        top: 16,
        bottom: 20,
      },
      tableWidth: CONTENT_WIDTH,
      head: [ctx.isRtl ? [...ltrHsHeaders].reverse() : ltrHsHeaders],
      body: ctx.isRtl ? ltrHsRows.map((r) => [...r].reverse()) : ltrHsRows,
      theme: 'grid',
      showHead: 'everyPage',
      styles: {
        font: ctx.fontFamily,
        fontSize: 7.2,
        textColor: COLOR_TEXT,
        lineColor: COLOR_RULE,
        lineWidth: 0.2,
        cellPadding: { top: 2, right: 2.2, bottom: 2, left: 2.2 },
      },
      headStyles: {
        font: ctx.fontFamily,
        fillColor: COLOR_ACCENT,
        textColor: COLOR_WHITE,
        fontStyle: 'bold',
        fontSize: 7.2,
      },
      alternateRowStyles: {
        fillColor: COLOR_SURFACE,
      },
      columnStyles: hsColumnStyles,
      didParseCell: applyColumnAlignmentToHeadAndFoot(hsColumnStyles),
    });

    cursorY = getLastTableFinalY(doc, cursorY) + 5;
  }

  cursorY = drawNotesSection(doc, ctx, quote, cursorY);

  const gap = 6;
  const boxW = (CONTENT_WIDTH - gap) / 2;
  const boxH = 44;
  const y = ensureSpace(doc, cursorY, FOOTER_BLOCK_MIN_HEIGHT);

  const sumBoxX = ctx.isRtl ? MARGIN_LEFT + boxW + gap : MARGIN_LEFT;
  const sigBoxX = ctx.isRtl ? MARGIN_LEFT : MARGIN_LEFT + boxW + gap;

  doc.setFillColor(...COLOR_SURFACE);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.rect(sumBoxX, y, boxW, boxH, 'FD');

  drawSectionBar(doc, ctx, sumBoxX, y, boxW, 6, t.packingSummaryTitle, COLOR_NAVY);

  const summaryPairs: Array<[string, string]> = [
    [t.totalSkus, String(quote.products.length)],
    [t.totalPackages, totalPackages > 0 ? String(totalPackages) : '-'],
    [t.totalNetWeight, `${formatNumber(totalNetKg, 2)} kg`],
    [t.totalGrossWeight, `${formatNumber(totalGrossKg, 2)} kg`],
    [t.totalVolumeLabel, `${formatNumber(totalCbm, 3)} CBM`],
    [t.transportMode, t.transportModes[quote.logistics.transportMode] ?? t.transportModes.sea],
  ];

  let sumY = y + 11.2;
  for (const [label, value] of summaryPairs) {
    setPdfFont(doc, ctx, 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...COLOR_LABEL);

    if (ctx.isRtl) {
      doc.text(
        formatPdfText(doc, ctx, `${label}:`),
        sumBoxX + boxW - 2.5,
        sumY,
        { align: 'right' },
      );
      setPdfFont(doc, ctx, 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(...COLOR_NAVY);
      doc.text(formatPdfText(doc, ctx, value), sumBoxX + 2.5, sumY, {
        align: 'left',
      });
    } else {
      doc.text(formatPdfText(doc, ctx, `${label}:`), sumBoxX + 2.5, sumY);
      setPdfFont(doc, ctx, 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(...COLOR_NAVY);
      doc.text(formatPdfText(doc, ctx, value), sumBoxX + boxW - 2.5, sumY, {
        align: 'right',
      });
    }
    sumY += 5.2;
  }

  drawSignatureBox(doc, ctx, quote, sigBoxX, y, boxW, boxH);
  drawPageChrome(doc, ctx);

  return doc;
}

export async function generatePackingListPdf(
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
  lang: PdfLanguage = 'en',
): Promise<void> {
  const fontData = lang === 'en' ? undefined : await loadUnicodePdfFonts();
  const doc = buildPackingListPdfDoc(quote, result, incoterm, {
    lang,
    fontData,
  });
  const packingListNo =
    quote.terms.packingListNo?.trim() ||
    deriveDocumentNo(quote.terms.proformaNo, 'packing-list');
  const langSuffix = lang === 'en' ? '' : `_${lang.toUpperCase()}`;
  doc.save(
    `Packing_List_${safeFilenamePart(packingListNo)}_${incoterm}${langSuffix}.pdf`,
  );
}
