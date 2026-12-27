import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { jsPDF } from 'jspdf';
import {
  buildCommercialInvoicePdfDoc,
  buildPackingListPdfDoc,
  buildProformaPdfDoc,
  deriveDocumentNo,
  sanitizePdfText,
} from '@/lib/pdf-generator';
import { calculateQuote, roundCurrency } from '@/lib/trade-calculator';
import { createDemoQuote, createEmptyQuote } from '@/lib/demo-scenarios';
import { formatMoneyIso, formatNumber, INCOTERMS } from '@/lib/format';
import type { Quote } from '@/types/trade';

function decodePdfLiteralString(raw: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch !== '\\') {
      bytes.push(raw.charCodeAt(i) & 0xff);
      continue;
    }
    const next = raw[i + 1];
    if (next === undefined) break;
    if (next === 'n') {
      bytes.push(0x0a);
      i += 1;
    } else if (next === 'r') {
      bytes.push(0x0d);
      i += 1;
    } else if (next === 't') {
      bytes.push(0x09);
      i += 1;
    } else if (next === '(' || next === ')' || next === '\\') {
      bytes.push(next.charCodeAt(0));
      i += 1;
    } else if (/[0-7]/.test(next)) {
      let octal = next;
      if (i + 2 < raw.length && /[0-7]/.test(raw[i + 2])) {
        octal += raw[i + 2];
        if (i + 3 < raw.length && /[0-7]/.test(raw[i + 3])) {
          octal += raw[i + 3];
        }
      }
      bytes.push(parseInt(octal, 8) & 0xff);
      i += octal.length;
    } else {
      bytes.push(next.charCodeAt(0) & 0xff);
      i += 1;
    }
  }
  return Buffer.from(bytes).toString('latin1');
}

function extractText(doc: jsPDF): { rawHeader: string; allText: string } {
  const buffer = Buffer.from(doc.output('arraybuffer'));
  const rawHeader = buffer.subarray(0, 8).toString('ascii');
  const rawLatin1 = buffer.toString('latin1');
  const chunks: string[] = [];
  let cursor = 0;

  while (cursor < buffer.length) {
    const startIdx = rawLatin1.indexOf('stream', cursor);
    if (startIdx === -1) break;
    let dataStart = startIdx + 6;
    if (rawLatin1[dataStart] === '\r' && rawLatin1[dataStart + 1] === '\n') {
      dataStart += 2;
    } else if (rawLatin1[dataStart] === '\n' || rawLatin1[dataStart] === '\r') {
      dataStart += 1;
    } else {
      cursor = dataStart;
      continue;
    }
    const endIdx = rawLatin1.indexOf('endstream', dataStart);
    if (endIdx === -1) break;
    let dataEnd = endIdx;
    if (dataEnd > dataStart && rawLatin1[dataEnd - 1] === '\n') dataEnd -= 1;
    if (dataEnd > dataStart && rawLatin1[dataEnd - 1] === '\r') dataEnd -= 1;

    const dictSlice = rawLatin1.slice(Math.max(0, startIdx - 220), startIdx);
    const slice = buffer.subarray(dataStart, dataEnd);
    let decoded = '';
    if (dictSlice.includes('/FlateDecode')) {
      try {
        decoded = zlib.inflateSync(slice).toString('latin1');
      } catch {
        decoded = '';
      }
    } else {
      decoded = slice.toString('latin1');
    }

    if (decoded.includes('BT') && decoded.includes('ET')) {
      let i = 0;
      while (i < decoded.length) {
        if (decoded[i] === '(') {
          let depth = 1;
          let j = i + 1;
          let raw = '';
          while (j < decoded.length && depth > 0) {
            const c = decoded[j];
            if (c === '\\') {
              raw += c + (decoded[j + 1] ?? '');
              j += 2;
              continue;
            }
            if (c === '(') depth += 1;
            else if (c === ')') {
              depth -= 1;
              if (depth === 0) {
                j += 1;
                break;
              }
            }
            raw += c;
            j += 1;
          }
          chunks.push(decodePdfLiteralString(raw));
          i = j;
          continue;
        }
        i += 1;
      }
    }
    cursor = endIdx + 9;
  }

  return { rawHeader, allText: chunks.join('\n') };
}

describe('deriveDocumentNo', () => {
  it('derives CI and PL document numbers from PI references cleanly', () => {
    expect(deriveDocumentNo('PI-2026-0142', 'proforma')).toBe('PI-2026-0142');
    expect(deriveDocumentNo('PI-2026-0142', 'commercial-invoice')).toBe(
      'CI-2026-0142',
    );
    expect(deriveDocumentNo('PI-2026-0142', 'packing-list')).toBe(
      'PL-2026-0142',
    );
    expect(deriveDocumentNo('INV-99', 'commercial-invoice')).toBe('CI-INV-99');
    expect(deriveDocumentNo('CI-77', 'commercial-invoice')).toBe('CI-77');
    expect(deriveDocumentNo('', 'packing-list')).toBe('PL-Draft');
  });
});

describe('Commercial Invoice & Packing List PDFs', () => {
  const demo = createDemoQuote();
  const result = calculateQuote(demo);

  for (const incoterm of INCOTERMS) {
    it(`generates Commercial Invoice matching Proforma totals for ${incoterm}`, () => {
      const piText = extractText(buildProformaPdfDoc(demo, result, incoterm));
      const ci = extractText(buildCommercialInvoicePdfDoc(demo, result, incoterm));
      const expectedTotal = formatMoneyIso(
        roundCurrency(result.incoterms[incoterm].recommendedPrice),
        demo.currency.quoteCurrency,
      );

      expect(ci.rawHeader.startsWith('%PDF-')).toBe(true);
      expect(ci.allText).toContain('COMMERCIAL INVOICE');
      expect(ci.allText).toContain(demo.terms.invoiceNo!);
      expect(ci.allText).toContain(demo.terms.proformaNo);
      expect(ci.allText).toContain('DECLARATIONS (ORIGIN & PAYMENT)');
      expect(ci.allText).toContain('Origin Declaration:');
      expect(ci.allText).toContain('Payment Declaration:');
      expect(ci.allText).toContain('A.TR movement certificate');
      expect(ci.allText).toContain(expectedTotal);
      expect(piText.allText).toContain(expectedTotal);

      for (const product of demo.products) {
        expect(ci.allText).toContain(product.hsCode);
      }
      expect(ci.allText).not.toContain('NaN');
      expect(ci.allText).not.toContain('undefined');
      expect(ci.allText).not.toContain('[object Object]');
    });
  }

  it('generates Packing List with package breakdown, marks, HS summary, matching weights/CBM, and no commercial Grand Total', () => {
    const pl = extractText(buildPackingListPdfDoc(demo, result, 'CIF'));

    expect(pl.rawHeader.startsWith('%PDF-')).toBe(true);
    expect(pl.allText).toContain('PACKING LIST');
    expect(pl.allText).toContain(demo.terms.packingListNo!);
    expect(pl.allText).toContain('4 Crate');
    expect(pl.allText).toContain('6 Pallet');
    expect(pl.allText).toContain('15 Carton');
    expect(pl.allText).toContain('120x80x85');
    expect(pl.allText).toContain('AHS-HAM #1-4');
    expect(pl.allText).toContain('HS CODE SUMMARY');
    expect(pl.allText).toContain('Total Packages:');
    expect(pl.allText).toContain('25');
    expect(pl.allText).toContain(formatNumber(result.totals.totalNetWeightKg, 2));
    expect(pl.allText).toContain(formatNumber(result.totals.totalGrossWeightKg, 2));
    expect(pl.allText).toContain(formatNumber(result.totals.totalCbm, 3));
    expect(pl.allText.toUpperCase()).not.toContain('GRAND TOTAL');

    for (const product of demo.products) {
      expect(pl.allText).toContain(product.hsCode);
      expect(pl.allText).toContain(sanitizePdfText(product.name).slice(0, 12));
    }
    expect(pl.allText).not.toContain('NaN');
    expect(pl.allText).not.toContain('undefined');
  });

  it('handles empty products and missing packaging fields cleanly', () => {
    const empty: Quote = {
      ...createEmptyQuote(),
      products: [],
    };
    const emptyResult = calculateQuote(empty);
    const pl = extractText(buildPackingListPdfDoc(empty, emptyResult, 'EXW'));
    const ci = extractText(
      buildCommercialInvoicePdfDoc(empty, emptyResult, 'EXW'),
    );

    expect(pl.rawHeader.startsWith('%PDF-')).toBe(true);
    expect(pl.allText).toContain('No product line items specified');
    expect(ci.rawHeader.startsWith('%PDF-')).toBe(true);
    expect(ci.allText).toContain('No product line items specified');
    expect(ci.allText).toContain('Origin Declaration:');
  });

  it('defaults undefined packageType to Carton instead of Pkg on Packing List', () => {
    const withMissingType = structuredClone(demo);
    withMissingType.products[0].packageCount = 10;
    delete withMissingType.products[0].packageType;

    const pl = extractText(
      buildPackingListPdfDoc(withMissingType, result, 'CIF'),
    );
    expect(pl.allText).toContain('10 Carton');
    expect(pl.allText).not.toContain('10 Pkg');
  });
});
