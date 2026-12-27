import type { jsPDF } from 'jspdf';
import type {
  Incoterm,
  PdfLanguage,
  Quote,
  QuoteCalculationResult,
} from '@/types/trade';
import { getIncotermLocation } from '../format';
import { loadUnicodePdfFonts } from './fonts';
import {
  COLOR_ACCENT,
  COLOR_BORDER,
  COLOR_LABEL,
  COLOR_SURFACE,
  COLOR_TEXT,
  CONTENT_WIDTH,
  MARGIN_LEFT,
  buildReconciledFinancials,
  cleanCtxField,
  createA4PdfDoc,
  createRenderContext,
  deriveDocumentNo,
  drawBankAndSignatureBlock,
  drawCommercialTermsBox,
  drawFinancialSummarySection,
  drawHeader,
  drawNotesSection,
  drawPageChrome,
  drawPartiesSection,
  drawProductTable,
  drawSectionBar,
  ensureSpace,
  formatPdfText,
  safeFilenamePart,
  setPdfFont,
  wrapPdfText,
  type PdfRenderContext,
  type PdfRenderOptions,
} from './shared';

function drawDeclarationsBox(
  doc: jsPDF,
  ctx: PdfRenderContext,
  quote: Quote,
  startY: number,
): number {
  const t = ctx.t;
  const originText =
    cleanCtxField(ctx, quote.terms.originDeclaration, '') ||
    t.defaultOriginDeclaration(
      cleanCtxField(ctx, quote.terms.countryOfOrigin, 'Turkey'),
    );
  const paymentText =
    cleanCtxField(ctx, quote.terms.paymentDeclaration, '') ||
    t.defaultPaymentDeclaration(
      cleanCtxField(ctx, quote.terms.paymentTerms, '-'),
    );

  const innerW = CONTENT_WIDTH - 6;
  const headerH = 6;
  setPdfFont(doc, ctx, 'normal');
  doc.setFontSize(7.2);
  const originLines = wrapPdfText(doc, ctx, originText, innerW);
  const paymentLines = wrapPdfText(doc, ctx, paymentText, innerW);

  const totalH =
    headerH +
    4 +
    3.4 +
    originLines.length * 3.3 +
    3.2 +
    3.4 +
    paymentLines.length * 3.3 +
    3;

  const y = ensureSpace(doc, startY, totalH + 4);

  doc.setFillColor(...COLOR_SURFACE);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.rect(MARGIN_LEFT, y, CONTENT_WIDTH, totalH, 'FD');

  drawSectionBar(
    doc,
    ctx,
    MARGIN_LEFT,
    y,
    CONTENT_WIDTH,
    headerH,
    t.declarationsTitle,
    COLOR_ACCENT,
  );

  const textX = ctx.isRtl ? MARGIN_LEFT + CONTENT_WIDTH - 3 : MARGIN_LEFT + 3;
  const align = ctx.isRtl ? 'right' : 'left';

  let cursorY = y + headerH + 4;
  setPdfFont(doc, ctx, 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR_LABEL);
  doc.text(formatPdfText(doc, ctx, `${t.originDeclaration}:`), textX, cursorY, {
    align,
  });
  cursorY += 3.4;

  setPdfFont(doc, ctx, 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLOR_TEXT);
  doc.text(originLines, textX, cursorY, { align });
  cursorY += originLines.length * 3.3 + 3.2;

  setPdfFont(doc, ctx, 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR_LABEL);
  doc.text(formatPdfText(doc, ctx, `${t.paymentDeclaration}:`), textX, cursorY, {
    align,
  });
  cursorY += 3.4;

  setPdfFont(doc, ctx, 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLOR_TEXT);
  doc.text(paymentLines, textX, cursorY, { align });

  return y + totalH + 5;
}

export function buildCommercialInvoicePdfDoc(
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
  options?: PdfRenderOptions,
): jsPDF {
  const doc = createA4PdfDoc();
  const ctx = createRenderContext(doc, options);
  const { rows, exwSubtotal, charges, grandTotal } = buildReconciledFinancials(
    quote,
    result,
    incoterm,
    ctx,
  );

  const invoiceNo =
    quote.terms.invoiceNo?.trim() ||
    deriveDocumentNo(quote.terms.proformaNo, 'commercial-invoice');
  const invoiceDate = quote.terms.invoiceDate?.trim() || quote.terms.issueDate;
  const location = getIncotermLocation(quote, incoterm).trim();
  const incotermLabel = location ? `${incoterm} ${location}` : incoterm;

  let cursorY = drawHeader(doc, ctx, quote, {
    title: ctx.t.commercialInvoiceTitle,
    subtitle: ctx.t.commercialInvoiceSubtitle,
    metaRows: [
      { label: ctx.t.invoiceNo, value: cleanCtxField(ctx, invoiceNo, '-') },
      { label: ctx.t.invoiceDate, value: cleanCtxField(ctx, invoiceDate, '-') },
      { label: ctx.t.proformaRef, value: cleanCtxField(ctx, quote.terms.proformaNo, '-') },
      { label: ctx.t.selectedIncoterm, value: incotermLabel, accent: true },
    ],
  });
  cursorY = drawPartiesSection(doc, ctx, quote, cursorY);
  cursorY = drawCommercialTermsBox(doc, ctx, quote, result, incoterm, cursorY);
  cursorY = drawProductTable(
    doc,
    ctx,
    rows,
    exwSubtotal,
    result.quoteCurrency,
    cursorY,
  );
  cursorY = drawFinancialSummarySection(
    doc,
    ctx,
    quote,
    result,
    incoterm,
    exwSubtotal,
    charges,
    grandTotal,
    cursorY,
  );
  cursorY = drawDeclarationsBox(doc, ctx, quote, cursorY);
  cursorY = drawNotesSection(doc, ctx, quote, cursorY);
  drawBankAndSignatureBlock(doc, ctx, quote, cursorY);
  drawPageChrome(doc, ctx);

  return doc;
}

export async function generateCommercialInvoicePdf(
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
  lang: PdfLanguage = 'en',
): Promise<void> {
  const fontData = lang === 'en' ? undefined : await loadUnicodePdfFonts();
  const doc = buildCommercialInvoicePdfDoc(quote, result, incoterm, {
    lang,
    fontData,
  });
  const invoiceNo =
    quote.terms.invoiceNo?.trim() ||
    deriveDocumentNo(quote.terms.proformaNo, 'commercial-invoice');
  const langSuffix = lang === 'en' ? '' : `_${lang.toUpperCase()}`;
  doc.save(
    `Commercial_Invoice_${safeFilenamePart(invoiceNo)}_${incoterm}${langSuffix}.pdf`,
  );
}
