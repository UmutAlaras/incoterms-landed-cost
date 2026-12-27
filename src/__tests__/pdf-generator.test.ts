import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { jsPDF } from 'jspdf';
import { buildProformaPdfDoc, sanitizePdfText } from '@/lib/pdf-generator';
import { calculateQuote, roundCurrency } from '@/lib/trade-calculator';
import { createDemoQuote, createEmptyQuote } from '@/lib/demo-scenarios';
import {
  formatMoneyIso,
  getIncotermLocation,
  INCOTERMS,
} from '@/lib/format';
import type { Quote } from '@/types/trade';

/**
 * Decodes a PDF literal string body (inside parentheses) using WinAnsi/Latin-1
 * byte semantics, handling escaped characters and octal sequences.
 */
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
    } else if (next === 'b') {
      bytes.push(0x08);
      i += 1;
    } else if (next === 'f') {
      bytes.push(0x0c);
      i += 1;
    } else if (next === '(' || next === ')' || next === '\\') {
      bytes.push(next.charCodeAt(0));
      i += 1;
    } else if (next === '\r' || next === '\n') {
      if (next === '\r' && raw[i + 2] === '\n') i += 2;
      else i += 1;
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

/**
 * Parses PDF content stream operators to extract all rendered text tokens.
 */
function extractTextFromContentStream(streamContent: string): string {
  const parts: string[] = [];
  let i = 0;

  while (i < streamContent.length) {
    if (streamContent[i] === '(') {
      let depth = 1;
      let j = i + 1;
      let raw = '';
      while (j < streamContent.length && depth > 0) {
        const c = streamContent[j];
        if (c === '\\') {
          raw += c + (streamContent[j + 1] ?? '');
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
      const decoded = decodePdfLiteralString(raw);
      parts.push(decoded);
      i = j;
      continue;
    }
    i += 1;
  }

  return parts.join('\n');
}

/**
 * Extracts binary PDF bytes, asserts `%PDF-` header, and decompresses all
 * FlateDecode content streams to return extracted text per stream & combined.
 */
function inspectPdf(doc: jsPDF): {
  rawHeader: string;
  byteLength: number;
  pageCount: number;
  streams: string[];
  allText: string;
} {
  const buffer = Buffer.from(doc.output('arraybuffer'));
  const rawHeader = buffer.subarray(0, 8).toString('ascii');
  const rawLatin1 = buffer.toString('latin1');

  const streams: string[] = [];
  const streamToken = 'stream';
  const endStreamToken = 'endstream';
  let cursor = 0;

  while (cursor < buffer.length) {
    const startIdx = rawLatin1.indexOf(streamToken, cursor);
    if (startIdx === -1) break;

    let dataStart = startIdx + streamToken.length;
    if (rawLatin1[dataStart] === '\r' && rawLatin1[dataStart + 1] === '\n') {
      dataStart += 2;
    } else if (rawLatin1[dataStart] === '\n' || rawLatin1[dataStart] === '\r') {
      dataStart += 1;
    } else {
      cursor = dataStart;
      continue;
    }

    const endIdx = rawLatin1.indexOf(endStreamToken, dataStart);
    if (endIdx === -1) break;

    // Trim trailing newline right before `endstream`
    let dataEnd = endIdx;
    if (dataEnd > dataStart && rawLatin1[dataEnd - 1] === '\n') {
      dataEnd -= 1;
    }
    if (dataEnd > dataStart && rawLatin1[dataEnd - 1] === '\r') {
      dataEnd -= 1;
    }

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
      streams.push(extractTextFromContentStream(decoded));
    }

    cursor = endIdx + endStreamToken.length;
  }

  return {
    rawHeader,
    byteLength: buffer.byteLength,
    pageCount: doc.getNumberOfPages(),
    streams,
    allText: streams.join('\n'),
  };
}

/**
 * Extracts all ISO money tokens (e.g., "EUR 1,234.56" or "-EUR 0.01") from a text slice.
 */
function extractMoneyTokens(text: string, currency: string): number[] {
  const re = new RegExp(`(-?)${currency}\\s+([0-9,]+\\.\\d{2})`, 'g');
  const values: number[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const sign = match[1] === '-' ? -1 : 1;
    values.push(sign * Number.parseFloat(match[2].replace(/,/g, '')));
  }
  return values;
}

const FORBIDDEN_SUBSTRINGS = ['NaN', 'undefined', '[object Object]'];
const FORBIDDEN_BROKEN_GLYPHS = ['ğ', 'Ğ', 'ş', 'Ş', 'ı', 'İ', '₺', '→'];

function assertNoCorruptTokens(text: string): void {
  for (const bad of FORBIDDEN_SUBSTRINGS) {
    expect(text, `Found forbidden token "${bad}" in PDF text`).not.toContain(bad);
  }
  for (const glyph of FORBIDDEN_BROKEN_GLYPHS) {
    expect(
      text,
      `Found untransliterated glyph "${glyph}" in PDF text`,
    ).not.toContain(glyph);
  }
}

describe('sanitizePdfText', () => {
  it('transliterates Turkish letters, currency symbols, arrows, and typography', () => {
    const input =
      'Şehir: İstanbul, Iğdır — Çekiş gücü ≥ 100 ≤ 200 • ₺1.250 €500 £250 → ← ↔ “Test” ‘OK’…\u00A0Incoterms® 2020';
    const out = sanitizePdfText(input);

    expect(out).toContain('Sehir: Istanbul, Igdir - Çekis gücü >= 100 <= 200');
    expect(out).toContain('TRY1.250 EUR500 GBP250 -> <- <-> "Test" \'OK\'...');
    expect(out).toContain('Incoterms® 2020');

    for (const glyph of FORBIDDEN_BROKEN_GLYPHS) {
      expect(out).not.toContain(glyph);
    }
    expect(out).not.toContain('€');
    expect(out).not.toContain('£');
    expect(out).not.toContain('\u00A0');
  });

  it('normalizes decomposed Unicode characters (NFD) and strips non-WinAnsi chars', () => {
    // g + combining breve = ğ, s + combining cedilla = ş, emoji stripped
    const nfd = 'g\u0306 s\u0327 c\u0327 o\u0308 u\u0308 \u{1F6A2}\nLine2';
    const out = sanitizePdfText(nfd);
    expect(out).toBe('g s ç ö ü \nLine2');
  });

  it('handles empty and tab/CRLF inputs safely', () => {
    expect(sanitizePdfText('')).toBe('');
    expect(sanitizePdfText('A\tB\r\nC\rD')).toBe('A B\nC\nD');
  });
});

describe('buildProformaPdfDoc — demo scenario across all 4 Incoterms', () => {
  const demo = createDemoQuote();
  const result = calculateQuote(demo);

  it('matches independently verified demo calculation totals', () => {
    // Independent hand-verified calculations for createDemoQuote()
    expect(result.totals.productBaseCost).toBeCloseTo(22730.8855890411, 8);
    expect(result.totals.exportPackagingCost).toBeCloseTo(629.8849315068494, 8);
    expect(result.totals.exportLogisticsCost).toBeCloseTo(1063.605698630137, 8);
    expect(result.totals.cfrValue).toBeCloseTo(26274.376219178088, 8);
    expect(result.totals.insuranceCost).toBeCloseTo(86.99251682882282, 8);
    expect(result.totals.cifValue).toBeCloseTo(26361.368736006913, 8);
    expect(result.totals.customsDutyCost).toBeCloseTo(3163.3642483208296, 8);
    expect(result.totals.importVatCost).toBeCloseTo(5609.699267022271, 8);
    expect(result.totals.destinationCosts).toBeCloseTo(1340, 8);

    expect(roundCurrency(result.incoterms.EXW.recommendedPrice)).toBe(28488.74);
    expect(roundCurrency(result.incoterms.FOB.recommendedPrice)).toBe(29785.82);
    expect(roundCurrency(result.incoterms.CIF.recommendedPrice)).toBe(32148.01);
    expect(roundCurrency(result.incoterms.DDP.recommendedPrice)).toBe(44481.01);
  });

  for (const incoterm of INCOTERMS) {
    it(`generates valid, reconciled English Proforma PDF for ${incoterm}`, () => {
      const doc = buildProformaPdfDoc(demo, result, incoterm);
      const pdf = inspectPdf(doc);

      expect(pdf.rawHeader.startsWith('%PDF-')).toBe(true);
      expect(pdf.byteLength).toBeGreaterThan(1000);
      expect(pdf.pageCount).toBeGreaterThanOrEqual(1);
      expect(pdf.streams.length).toBeGreaterThanOrEqual(1);

      const expectedGrandTotal = formatMoneyIso(
        roundCurrency(result.incoterms[incoterm].recommendedPrice),
        demo.currency.quoteCurrency,
      );
      const sanitizedLocation = sanitizePdfText(
        getIncotermLocation(demo, incoterm),
      );

      // Required English Proforma fields
      expect(pdf.allText).toContain('PROFORMA INVOICE');
      expect(pdf.allText).toContain(demo.terms.proformaNo);
      expect(pdf.allText).toContain(
        sanitizePdfText(demo.exporter.companyName),
      );
      expect(pdf.allText).toContain(
        sanitizePdfText(demo.consignee.companyName),
      );
      expect(pdf.allText).toContain('Incoterms');
      expect(pdf.allText).toContain(`${incoterm} ${sanitizedLocation}`);
      expect(pdf.allText).toContain('Port of Loading');
      expect(pdf.allText).toContain('Port of Discharge');
      expect(pdf.allText).toContain('Country of Origin');
      expect(pdf.allText).toContain('Payment Terms');
      expect(pdf.allText).toContain('HS Code');
      expect(pdf.allText.toUpperCase()).toContain('GRAND TOTAL');
      expect(pdf.allText).toContain('IBAN');
      expect(pdf.allText).toContain('SWIFT');
      expect(pdf.allText).toContain('Signature');
      expect(pdf.allText).toContain(expectedGrandTotal);

      // Verify all HS Codes present
      for (const product of demo.products) {
        expect(pdf.allText).toContain(product.hsCode);
      }

      // Verify financial summary section amounts sum exactly to Grand Total
      const summaryStart = pdf.allText.indexOf(
        `FINANCIAL SUMMARY (${demo.currency.quoteCurrency})`,
      );
      const grandTotalMarker = pdf.allText.indexOf(
        'GRAND TOTAL',
        Math.max(0, summaryStart),
      );
      expect(summaryStart).toBeGreaterThan(-1);
      expect(grandTotalMarker).toBeGreaterThan(summaryStart);

      const summaryBodySlice = pdf.allText.slice(summaryStart, grandTotalMarker);
      const chargeTokens = extractMoneyTokens(
        summaryBodySlice,
        demo.currency.quoteCurrency,
      );
      expect(chargeTokens.length).toBeGreaterThanOrEqual(1);
      const summedSummary = roundCurrency(
        chargeTokens.reduce((acc, v) => acc + v, 0),
      );
      expect(summedSummary).toBe(
        roundCurrency(result.incoterms[incoterm].recommendedPrice),
      );

      // No corruption or untransliterated Turkish glyphs
      assertNoCorruptTokens(pdf.allText);
    });
  }

  it('reconciles cleanly in markup mode across all 4 Incoterms', () => {
    const markupQuote: Quote = {
      ...createDemoQuote(),
      profitMode: 'markup',
      profitRatePct: 22.5,
    };
    const markupResult = calculateQuote(markupQuote);

    for (const incoterm of INCOTERMS) {
      const doc = buildProformaPdfDoc(markupQuote, markupResult, incoterm);
      const pdf = inspectPdf(doc);
      const expectedGrandTotal = roundCurrency(
        markupResult.incoterms[incoterm].recommendedPrice,
      );

      expect(pdf.allText).toContain(
        formatMoneyIso(expectedGrandTotal, markupQuote.currency.quoteCurrency),
      );

      const summaryStart = pdf.allText.indexOf('FINANCIAL SUMMARY');
      const grandTotalMarker = pdf.allText.indexOf('GRAND TOTAL', summaryStart);
      const summaryTokens = extractMoneyTokens(
        pdf.allText.slice(summaryStart, grandTotalMarker),
        markupQuote.currency.quoteCurrency,
      );
      expect(roundCurrency(summaryTokens.reduce((a, b) => a + b, 0))).toBe(
        expectedGrandTotal,
      );
      assertNoCorruptTokens(pdf.allText);
    }
  });
});

describe('buildProformaPdfDoc — edge cases', () => {
  it('handles empty products array cleanly across all Incoterms', () => {
    const quote: Quote = {
      ...createEmptyQuote(),
      products: [],
      exporter: createDemoQuote().exporter,
      consignee: createDemoQuote().consignee,
      terms: createDemoQuote().terms,
    };
    const result = calculateQuote(quote);

    for (const incoterm of INCOTERMS) {
      const doc = buildProformaPdfDoc(quote, result, incoterm);
      const pdf = inspectPdf(doc);

      expect(pdf.rawHeader.startsWith('%PDF-')).toBe(true);
      expect(pdf.allText).toContain('No product line items specified');
      expect(pdf.allText).toContain(
        formatMoneyIso(
          roundCurrency(result.incoterms[incoterm].recommendedPrice),
          quote.currency.quoteCurrency,
        ),
      );
      assertNoCorruptTokens(pdf.allText);
    }
  });

  it('handles missing, empty, unsupported, and corrupt logoDataUrl safely', () => {
    const badLogos: Array<string | undefined> = [
      undefined,
      '',
      '   ',
      'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      'data:image/png;base64,NOT_A_VALID_PNG',
      'https://example.com/logo.png',
    ];

    for (const logoDataUrl of badLogos) {
      const quote = createDemoQuote();
      quote.exporter.logoDataUrl = logoDataUrl;
      const result = calculateQuote(quote);

      const doc = buildProformaPdfDoc(quote, result, 'CIF');
      const pdf = inspectPdf(doc);
      expect(pdf.rawHeader.startsWith('%PDF-')).toBe(true);
      expect(pdf.allText).toContain('PROFORMA INVOICE');
      assertNoCorruptTokens(pdf.allText);
    }

    // Valid 1x1 PNG data URL renders cleanly without throwing
    const validPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const quoteWithLogo = createDemoQuote();
    quoteWithLogo.exporter.logoDataUrl = validPng;
    const resultWithLogo = calculateQuote(quoteWithLogo);
    const docWithLogo = buildProformaPdfDoc(quoteWithLogo, resultWithLogo, 'CIF');
    const pdfWithLogo = inspectPdf(docWithLogo);
    expect(pdfWithLogo.rawHeader.startsWith('%PDF-')).toBe(true);
    expect(pdfWithLogo.allText).toContain('PROFORMA INVOICE');
    assertNoCorruptTokens(pdfWithLogo.allText);
  });

  it('paginates a 25-SKU quote cleanly with bank & signature block on the last page', () => {
    const base = createDemoQuote();
    base.products = Array.from({ length: 25 }, (_, i) => ({
      id: `sku-${i + 1}`,
      name: `Hassas İmalat Şaftı & Yataklama Grubu #${i + 1} (Uzun Açıklama Testi)`,
      hsCode: `8483.10.95.00.${String(i + 1).padStart(2, '0')}`,
      quantity: 10 + i * 2,
      unit: i % 2 === 0 ? 'pcs' : 'set',
      unitCost: { amount: 150 + i * 15, currency: i % 3 === 0 ? 'TRY' : i % 3 === 1 ? 'USD' : 'EUR' },
      unitNetWeightKg: 1.5,
      unitGrossWeightKg: 1.8,
      totalCbm: 0.45,
    }));
    const result = calculateQuote(base);

    const doc = buildProformaPdfDoc(base, result, 'DDP');
    const pdf = inspectPdf(doc);

    expect(pdf.rawHeader.startsWith('%PDF-')).toBe(true);
    expect(pdf.pageCount).toBeGreaterThanOrEqual(2);
    expect(pdf.allText).toContain(`Page ${pdf.pageCount} of ${pdf.pageCount}`);

    // Bank & signature block must appear on the last page stream
    const lastPageText = pdf.streams[pdf.streams.length - 1];
    expect(lastPageText).toContain('SELLER BANK DETAILS');
    expect(lastPageText).toContain('AUTHORIZED SIGNATURE & STAMP');
    expect(lastPageText).toContain(base.exporter.iban);
    expect(lastPageText).toContain(base.exporter.swiftBic);

    assertNoCorruptTokens(pdf.allText);
  });

  it('handles productBaseCost === 0 with non-zero export packaging accurately', () => {
    const quote = createEmptyQuote();
    quote.exporter = createDemoQuote().exporter;
    quote.consignee = createDemoQuote().consignee;
    quote.terms = createDemoQuote().terms;
    quote.products = [
      {
        id: 'sku-free-sample',
        name: 'Ücretsiz Numune Şaft',
        hsCode: '8483.10.00.00.00',
        quantity: 5,
        unit: 'pcs',
        unitCost: { amount: 0, currency: 'EUR' },
        unitNetWeightKg: 1,
        unitGrossWeightKg: 1.2,
        totalCbm: 0.1,
      },
    ];
    quote.logistics.exportPackaging = { amount: 250, currency: 'EUR' };
    quote.profitMode = 'margin';
    quote.profitRatePct = 20;

    const result = calculateQuote(quote);
    // 250 / (1 - 0.2) = 312.50
    expect(roundCurrency(result.incoterms.EXW.recommendedPrice)).toBe(312.5);

    const doc = buildProformaPdfDoc(quote, result, 'EXW');
    const pdf = inspectPdf(doc);

    expect(pdf.rawHeader.startsWith('%PDF-')).toBe(true);
    expect(pdf.allText).toContain('Export Packaging');
    expect(pdf.allText).toContain('EUR 312.50');
    assertNoCorruptTokens(pdf.allText);
  });

  it('handles zero total cost without NaN or negative artifacts', () => {
    const quote = createEmptyQuote();
    quote.logistics.insuranceRatePct = 0;
    const result = calculateQuote(quote);

    const doc = buildProformaPdfDoc(quote, result, 'DDP');
    const pdf = inspectPdf(doc);

    expect(pdf.rawHeader.startsWith('%PDF-')).toBe(true);
    expect(pdf.allText).toContain('EUR 0.00');
    assertNoCorruptTokens(pdf.allText);
  });

  it('does not produce a negative charge line when FOB has zero export logistics and boundary rounding', () => {
    // Exact DEF-02 reproducer: 4.27 / (1 - 0.44) = 7.624999999999998 -> grandTotal 7.62
    // while multiply-then-divide gave 7.625 -> exwSubtotal 7.63 and -EUR 0.01 charge line.
    const exactCases = [
      { amount: 4.27, margin: 44 },
      { amount: 100.005, margin: 17 },
    ];

    for (const tc of exactCases) {
      const quote = createEmptyQuote();
      quote.currency.quoteCurrency = 'EUR';
      quote.products = [
        {
          id: 'sku-boundary',
          name: 'Boundary Item',
          hsCode: '1234.56.78.90',
          quantity: 1,
          unit: 'pcs',
          unitCost: { amount: tc.amount, currency: 'EUR' },
          unitNetWeightKg: 1,
          unitGrossWeightKg: 1,
          totalCbm: 0.1,
        },
      ];
      quote.profitMode = 'margin';
      quote.profitRatePct = tc.margin;
      quote.logistics.exportPackaging = { amount: 0, currency: 'EUR' };
      quote.logistics.inlandFreightOrigin = { amount: 0, currency: 'EUR' };
      quote.logistics.exportCustoms = { amount: 0, currency: 'EUR' };
      quote.logistics.originTHC = { amount: 0, currency: 'EUR' };

      const result = calculateQuote(quote);
      const doc = buildProformaPdfDoc(quote, result, 'FOB');
      const pdf = inspectPdf(doc);

      expect(pdf.rawHeader.startsWith('%PDF-')).toBe(true);
      expect(pdf.allText).not.toContain('-EUR ');
      expect(pdf.allText).toContain(
        formatMoneyIso(
          roundCurrency(result.incoterms.FOB.recommendedPrice),
          'EUR',
        ),
      );
      assertNoCorruptTokens(pdf.allText);
    }
  });

  it('displays 4-decimal unit prices when needed for line-total accuracy and keeps exact-cent prices at 2 decimals', () => {
    const demo = createDemoQuote();
    const demoResult = calculateQuote(demo);
    const exwDoc = buildProformaPdfDoc(demo, demoResult, 'EXW');
    const exwPdf = inspectPdf(exwDoc);

    expect(exwPdf.allText).toContain('EUR 41.2441');
    expect(exwPdf.allText).toContain('EUR 35.7192');
    expect(exwPdf.allText).toContain('EUR 11.0554');
    assertNoCorruptTokens(exwPdf.allText);

    const exactQuote = createEmptyQuote();
    exactQuote.currency.quoteCurrency = 'EUR';
    exactQuote.profitMode = 'markup';
    exactQuote.profitRatePct = 0;
    exactQuote.products = [
      {
        id: 'sku-exact',
        name: 'Exact Price Item',
        hsCode: '8481.80.00.00',
        quantity: 4,
        unit: 'pcs',
        unitCost: { amount: 25, currency: 'EUR' },
        unitNetWeightKg: 1,
        unitGrossWeightKg: 1,
        totalCbm: 0.1,
      },
    ];
    const exactResult = calculateQuote(exactQuote);
    const exactDoc = buildProformaPdfDoc(exactQuote, exactResult, 'EXW');
    const exactPdf = inspectPdf(exactDoc);

    expect(exactPdf.allText).toContain('EUR 25.00');
    expect(exactPdf.allText).not.toContain('EUR 25.0000');
    assertNoCorruptTokens(exactPdf.allText);
  });

  it('distinguishes mixed-unit and single-unit quantities in the shipment summary card', () => {
    const demo = createDemoQuote();
    const demoResult = calculateQuote(demo);
    const mixedDoc = buildProformaPdfDoc(demo, demoResult, 'CIF');
    const mixedPdf = inspectPdf(mixedDoc);

    expect(mixedPdf.allText).toContain('Line Items: 3 SKUs');
    expect(mixedPdf.allText).toContain('(mixed)');
    assertNoCorruptTokens(mixedPdf.allText);

    const singleUnitQuote = createDemoQuote();
    singleUnitQuote.products = singleUnitQuote.products.map((item) => ({
      ...item,
      unit: 'pcs',
    }));
    const singleResult = calculateQuote(singleUnitQuote);
    const singleDoc = buildProformaPdfDoc(singleUnitQuote, singleResult, 'CIF');
    const singlePdf = inspectPdf(singleDoc);

    expect(singlePdf.allText).toContain('Total Qty: 1,150 Pcs');
    expect(singlePdf.allText).toContain('Avg. Price:');
    expect(singlePdf.allText).not.toContain('(mixed)');
    assertNoCorruptTokens(singlePdf.allText);
  });

  it('renders very long bank name, account holder, and IBAN without overflowing or corrupting text', () => {
    const quote = createDemoQuote();
    quote.exporter.bankName =
      'Uluslararasi Ticaret ve Sanayi Kalkinma Bankasi Genel Mudurlugu Dis Islemler Subesi';
    quote.exporter.accountHolder =
      'Anadolu Hassas Makine Otomasyon Endustriyel Ekipmanlar ve Tekstil Ithalat Ihracat A.S.';
    quote.exporter.iban =
      'TR33 0006 4000 0021 2345 6789 0199 8877 6655 4433 2211';

    const result = calculateQuote(quote);
    const doc = buildProformaPdfDoc(quote, result, 'DDP');
    const pdf = inspectPdf(doc);

    expect(pdf.rawHeader.startsWith('%PDF-')).toBe(true);
    expect(pdf.allText).toContain('SELLER BANK DETAILS');
    expect(pdf.allText).toContain('AUTHORIZED SIGNATURE & STAMP');
    expect(pdf.allText).toContain('TR33 0006 4000 0021');
    assertNoCorruptTokens(pdf.allText);
  });
});
