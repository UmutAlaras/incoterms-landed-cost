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
  buildReconciledFinancials,
  cleanCtxField,
  createA4PdfDoc,
  createRenderContext,
  drawBankAndSignatureBlock,
  drawCommercialTermsBox,
  drawFinancialSummarySection,
  drawHeader,
  drawNotesSection,
  drawPageChrome,
  drawPartiesSection,
  drawProductTable,
  safeFilenamePart,
  type PdfRenderOptions,
} from './shared';

/**
 * Builds and returns a corporate-grade localized Proforma Invoice jsPDF instance
 * reconciled to the exact cent with the selected Incoterms® 2020 total.
 */
export function buildProformaPdfDoc(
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

  const location = getIncotermLocation(quote, incoterm).trim();
  const incotermLabel = location ? `${incoterm} ${location}` : incoterm;

  let cursorY = drawHeader(doc, ctx, quote, {
    title: ctx.t.proformaTitle,
    subtitle: ctx.t.proformaSubtitle,
    metaRows: [
      { label: ctx.t.proformaNo, value: cleanCtxField(ctx, quote.terms.proformaNo, '-') },
      { label: ctx.t.date, value: cleanCtxField(ctx, quote.terms.issueDate, '-') },
      { label: ctx.t.validityDate, value: cleanCtxField(ctx, quote.terms.validityDate, '-') },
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
  cursorY = drawNotesSection(doc, ctx, quote, cursorY);
  drawBankAndSignatureBlock(doc, ctx, quote, cursorY);
  drawPageChrome(doc, ctx);

  return doc;
}

export async function generateProformaPdf(
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
  lang: PdfLanguage = 'en',
): Promise<void> {
  const fontData = lang === 'en' ? undefined : await loadUnicodePdfFonts();
  const doc = buildProformaPdfDoc(quote, result, incoterm, { lang, fontData });
  const safeNo = safeFilenamePart(quote.terms.proformaNo || 'Draft');
  const langSuffix = lang === 'en' ? '' : `_${lang.toUpperCase()}`;
  doc.save(`Proforma_${safeNo}_${incoterm}${langSuffix}.pdf`);
}
