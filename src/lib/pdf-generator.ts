import type { jsPDF } from 'jspdf';
import type {
  Incoterm,
  PdfLanguage,
  Quote,
  QuoteCalculationResult,
  TradeDocumentType,
} from '@/types/trade';
import {
  sanitizePdfText,
  deriveDocumentNo,
  type PdfRenderOptions,
} from './pdf/shared';
import { buildProformaPdfDoc, generateProformaPdf } from './pdf/proforma';
import {
  buildCommercialInvoicePdfDoc,
  generateCommercialInvoicePdf,
} from './pdf/commercial-invoice';
import {
  buildPackingListPdfDoc,
  generatePackingListPdf,
} from './pdf/packing-list';

export type { PdfRenderOptions };

export {
  sanitizePdfText,
  deriveDocumentNo,
  buildProformaPdfDoc,
  generateProformaPdf,
  buildCommercialInvoicePdfDoc,
  generateCommercialInvoicePdf,
  buildPackingListPdfDoc,
  generatePackingListPdf,
};

export function buildTradeDocumentPdf(
  docType: TradeDocumentType,
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
  options?: PdfRenderOptions,
): jsPDF {
  switch (docType) {
    case 'commercial-invoice':
      return buildCommercialInvoicePdfDoc(quote, result, incoterm, options);
    case 'packing-list':
      return buildPackingListPdfDoc(quote, result, incoterm, options);
    case 'proforma':
    default:
      return buildProformaPdfDoc(quote, result, incoterm, options);
  }
}

export async function generateTradeDocumentPdf(
  docType: TradeDocumentType,
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
  lang: PdfLanguage = 'en',
): Promise<void> {
  switch (docType) {
    case 'commercial-invoice':
      await generateCommercialInvoicePdf(quote, result, incoterm, lang);
      return;
    case 'packing-list':
      await generatePackingListPdf(quote, result, incoterm, lang);
      return;
    case 'proforma':
    default:
      await generateProformaPdf(quote, result, incoterm, lang);
  }
}
