import type { jsPDF } from 'jspdf';
import type { Incoterm, Quote, QuoteCalculationResult } from '@/types/trade';
import { getIncotermLocation } from '../format';
import {
  buildReconciledFinancials,
  cleanField,
  createA4PdfDoc,
  drawBankAndSignatureBlock,
  drawCommercialTermsBox,
  drawFinancialSummarySection,
  drawHeader,
  drawNotesSection,
  drawPageChrome,
  drawPartiesSection,
  drawProductTable,
  safeFilenamePart,
  sanitizePdfText,
} from './shared';

/**
 * Builds and returns a corporate-grade English Proforma Invoice jsPDF instance
 * reconciled to the exact cent with the selected Incoterms® 2020 total.
 */
export function buildProformaPdfDoc(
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

  const location = sanitizePdfText(getIncotermLocation(quote, incoterm)).trim();
  const incotermLabel = location ? `${incoterm} ${location}` : incoterm;

  let cursorY = drawHeader(doc, quote, {
    title: 'PROFORMA INVOICE',
    subtitle: 'Commercial Quotation',
    metaRows: [
      { label: 'Proforma No', value: cleanField(quote.terms.proformaNo, '-') },
      { label: 'Date', value: cleanField(quote.terms.issueDate, '-') },
      { label: 'Validity Date', value: cleanField(quote.terms.validityDate, '-') },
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
  const safeNo = safeFilenamePart(quote.terms.proformaNo || 'Draft');
  doc.save(`Proforma_${safeNo}_${incoterm}.pdf`);
}
