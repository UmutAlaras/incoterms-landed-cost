import type { jsPDF } from 'jspdf';
import type {
  Incoterm,
  Quote,
  QuoteCalculationResult,
  TradeDocumentType,
} from '@/types/trade';
import { sanitizePdfText, deriveDocumentNo } from './pdf/shared';
import { buildProformaPdfDoc, generateProformaPdf } from './pdf/proforma';
import {
  buildCommercialInvoicePdfDoc,
  generateCommercialInvoicePdf,
} from './pdf/commercial-invoice';
import {
  buildPackingListPdfDoc,
  generatePackingListPdf,
} from './pdf/packing-list';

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
): jsPDF {
  switch (docType) {
    case 'commercial-invoice':
      return buildCommercialInvoicePdfDoc(quote, result, incoterm);
    case 'packing-list':
      return buildPackingListPdfDoc(quote, result, incoterm);
    case 'proforma':
    default:
      return buildProformaPdfDoc(quote, result, incoterm);
  }
}

export function generateTradeDocumentPdf(
  docType: TradeDocumentType,
  quote: Quote,
  result: QuoteCalculationResult,
  incoterm: Incoterm,
): void {
  switch (docType) {
    case 'commercial-invoice':
      generateCommercialInvoicePdf(quote, result, incoterm);
      return;
    case 'packing-list':
      generatePackingListPdf(quote, result, incoterm);
      return;
    case 'proforma':
    default:
      generateProformaPdf(quote, result, incoterm);
  }
}
