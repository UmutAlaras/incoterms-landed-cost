import type { jsPDF } from 'jspdf';
import type { Incoterm, Quote, QuoteCalculationResult } from '@/types/trade';
import { getIncotermLocation } from '../format';
import {
  COLOR_ACCENT,
  COLOR_BORDER,
  COLOR_LABEL,
  COLOR_SURFACE,
  COLOR_TEXT,
  CONTENT_WIDTH,
  MARGIN_LEFT,
  buildReconciledFinancials,
  cleanField,
  createA4PdfDoc,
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
  safeFilenamePart,
  sanitizePdfText,
} from './shared';

function drawDeclarationsBox(
  doc: jsPDF,
  quote: Quote,
  startY: number,
): number {
  const originText =
    sanitizePdfText(quote.terms.originDeclaration ?? '').trim() ||
    `We hereby certify that the goods described in this Commercial Invoice are true, correct, and originate from ${cleanField(quote.terms.countryOfOrigin, 'the stated country of origin')}.`;
  const paymentText =
    sanitizePdfText(quote.terms.paymentDeclaration ?? '').trim() ||
    `Payment terms: ${cleanField(quote.terms.paymentTerms, 'as agreed')}. Goods remain the property of the Seller until paid in full.`;

  const innerW = CONTENT_WIDTH - 6;
  const headerH = 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  const originLines = doc.splitTextToSize(originText, innerW) as string[];
  const paymentLines = doc.splitTextToSize(paymentText, innerW) as string[];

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
    MARGIN_LEFT,
    y,
    CONTENT_WIDTH,
    headerH,
    'DECLARATIONS (ORIGIN & PAYMENT)',
    COLOR_ACCENT,
  );

  let cursorY = y + headerH + 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR_LABEL);
  doc.text('Origin Declaration:', MARGIN_LEFT + 3, cursorY);
  cursorY += 3.4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLOR_TEXT);
  doc.text(originLines, MARGIN_LEFT + 3, cursorY);
  cursorY += originLines.length * 3.3 + 3.2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR_LABEL);
  doc.text('Payment Declaration:', MARGIN_LEFT + 3, cursorY);
  cursorY += 3.4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLOR_TEXT);
  doc.text(paymentLines, MARGIN_LEFT + 3, cursorY);

  return y + totalH + 5;
}

/**
 * Builds an English Commercial Invoice PDF reusing exact reconciled financials
 * from the active Proforma quote and adding origin & payment declarations.
 */
export function buildCommercialInvoicePdfDoc(
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
): jsPDF {
  const doc = createA4PdfDoc();
  const { rows, exwSubtotal, charges, grandTotal } = buildReconciledFinancials(
    quote,
    result,
    incoterm,
  );

  const invoiceNo =
    quote.terms.invoiceNo?.trim() ||
    deriveDocumentNo(quote.terms.proformaNo, 'commercial-invoice');
  const invoiceDate = quote.terms.invoiceDate?.trim() || quote.terms.issueDate;
  const location = sanitizePdfText(getIncotermLocation(quote, incoterm)).trim();
  const incotermLabel = location ? `${incoterm} ${location}` : incoterm;

  let cursorY = drawHeader(doc, quote, {
    title: 'COMMERCIAL INVOICE',
    subtitle: 'Export Customs & Payment Invoice',
    metaRows: [
      { label: 'Invoice No', value: cleanField(invoiceNo, '-') },
      { label: 'Invoice Date', value: cleanField(invoiceDate, '-') },
      { label: 'Proforma Ref.', value: cleanField(quote.terms.proformaNo, '-') },
      { label: 'Selected Incoterm', value: incotermLabel, accent: true },
    ],
  });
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
  cursorY = drawDeclarationsBox(doc, quote, cursorY);
  cursorY = drawNotesSection(doc, quote, cursorY);
  drawBankAndSignatureBlock(doc, quote, cursorY);
  drawPageChrome(doc);

  return doc;
}

export function generateCommercialInvoicePdf(
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
): void {
  const doc = buildCommercialInvoicePdfDoc(quote, result, incoterm);
  const invoiceNo =
    quote.terms.invoiceNo?.trim() ||
    deriveDocumentNo(quote.terms.proformaNo, 'commercial-invoice');
  doc.save(`Commercial_Invoice_${safeFilenamePart(invoiceNo)}_${incoterm}.pdf`);
}
