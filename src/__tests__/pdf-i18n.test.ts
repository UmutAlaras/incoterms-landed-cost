import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { jsPDF } from 'jspdf';
import { describe, expect, it } from 'vitest';
import {
  getPdfTranslations,
  PDF_LANGUAGES,
  PDF_TRANSLATIONS,
  shapeAndReorderArabicLine,
} from '@/lib/pdf-i18n';
import {
  buildTradeDocumentPdf,
  type PdfRenderOptions,
} from '@/lib/pdf-generator';
import {
  applyColumnAlignmentToHeadAndFoot,
  createRenderContext,
  formatTableCellText,
} from '@/lib/pdf/shared';
import {
  UNICODE_PDF_FONT_FAMILY,
  type UnicodePdfFontData,
} from '@/lib/pdf/fonts';
import { calculateQuote } from '@/lib/trade-calculator';
import { createDemoQuote } from '@/lib/demo-scenarios';
import type { PdfLanguage, TradeDocumentType } from '@/types/trade';

const FONTS_DIR = path.resolve(process.cwd(), 'public/fonts');

function loadTestFontData(): UnicodePdfFontData {
  return {
    regularBase64: fs
      .readFileSync(path.join(FONTS_DIR, 'DejaVuSans.ttf'))
      .toString('base64'),
    boldBase64: fs
      .readFileSync(path.join(FONTS_DIR, 'DejaVuSans-Bold.ttf'))
      .toString('base64'),
  };
}

function extractAsciiLiteralText(doc: jsPDF): string {
  const buffer = Buffer.from(doc.output('arraybuffer'));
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
      const matches = decoded.match(/\((?:\\.|[^\\()])*\)/g);
      if (matches) {
        chunks.push(...matches);
      }
    }
    cursor = endIdx + 9;
  }

  return chunks.join('\n');
}

describe('PDF i18n dictionaries', () => {
  const enKeys = Object.keys(PDF_TRANSLATIONS.en).sort();

  it('defines matching non-empty keys across EN, DE, FR, and AR', () => {
    expect(PDF_LANGUAGES.map((l) => l.code)).toEqual(['en', 'de', 'fr', 'ar']);

    for (const lang of ['en', 'de', 'fr', 'ar'] as PdfLanguage[]) {
      const dict = getPdfTranslations(lang);
      expect(Object.keys(dict).sort()).toEqual(enKeys);

      for (const [key, value] of Object.entries(dict)) {
        if (typeof value === 'string') {
          expect(value.trim().length, `${lang}.${key} should be non-empty`).toBeGreaterThan(0);
        } else if (typeof value === 'function') {
          const sample =
            key === 'pageOf'
              ? (value as (p: number, t: number) => string)(1, 2)
              : (value as (arg: string) => string)('Türkiye');
          expect(sample.trim().length, `${lang}.${key}() should be non-empty`).toBeGreaterThan(0);
        } else if (value && typeof value === 'object') {
          for (const [subKey, subVal] of Object.entries(
            value as Record<string, string>,
          )) {
            expect(
              subVal.trim().length,
              `${lang}.${key}.${subKey} should be non-empty`,
            ).toBeGreaterThan(0);
          }
        }
      }
    }
  });
});

describe('shapeAndReorderArabicLine', () => {
  const doc = new jsPDF();

  it('leaves pure LTR strings untouched', () => {
    const sample = 'EUR 12,450.00 | Incoterms® 2020 (2026-03-15)';
    expect(shapeAndReorderArabicLine(doc, sample)).toBe(sample);
  });

  it('shapes Arabic letters into Presentation Forms and preserves LTR numbers, currencies, dates, percentages, and balanced parens', () => {
    const line = 'فاتورة مبدئية EUR 12,450.00 (2026-03-15)';
    const visual = shapeAndReorderArabicLine(doc, line);

    // Must contain shaped Arabic Presentation Forms glyphs
    expect(/[\uFB50-\uFDFF\uFE70-\uFEFF]/.test(visual)).toBe(true);
    // LTR tokens must remain forward without reversal
    expect(visual).toContain('EUR 12,450.00');
    expect(visual).toContain('(2026-03-15)');
    expect(visual).not.toContain('00.054,21 RUE');
    expect(visual).not.toContain('51-30-6202');

    // Visual RTL order places date on the left, currency in the middle, Arabic on the right
    expect(visual.indexOf('(2026-03-15)')).toBeLessThan(
      visual.indexOf('EUR 12,450.00'),
    );
  });

  it('keeps percentages, @ rates, and Incoterms® 2020 readable inside Arabic text', () => {
    const line = 'تأمين البضائع (110% CIF @ 0.35%) وفق Incoterms® 2020';
    const visual = shapeAndReorderArabicLine(doc, line);

    expect(visual).toContain('(110% CIF @ 0.35%)');
    expect(visual).toContain('Incoterms® 2020');
    expect(visual).not.toContain('%53.0');
    expect(visual).not.toContain('0202');
  });
});

describe('multi-language PDF matrix (3 docs x 4 langs)', () => {
  const fontData = loadTestFontData();
  const demo = createDemoQuote();
  const result = calculateQuote(demo);
  const docTypes: TradeDocumentType[] = [
    'proforma',
    'commercial-invoice',
    'packing-list',
  ];
  const langs: PdfLanguage[] = ['en', 'de', 'fr', 'ar'];

  for (const docType of docTypes) {
    for (const lang of langs) {
      it(`builds ${docType} in ${lang.toUpperCase()} without errors`, () => {
        const options: PdfRenderOptions =
          lang === 'en' ? { lang } : { lang, fontData };
        const doc = buildTradeDocumentPdf(docType, demo, result, 'CIF', options);
        const bytes = Buffer.from(doc.output('arraybuffer'));
        const header = bytes.subarray(0, 8).toString('ascii');

        expect(header.startsWith('%PDF-')).toBe(true);
        expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);

        if (lang === 'en') {
          expect(bytes.byteLength).toBeGreaterThan(1500);
          const text = extractAsciiLiteralText(doc);
          expect(text).not.toContain('NaN');
          expect(text).not.toContain('undefined');
          expect(text).not.toContain('[object Object]');
        } else {
          expect(bytes.byteLength).toBeGreaterThan(15000);
          const fontList = doc.getFontList();
          expect(fontList[UNICODE_PDF_FONT_FAMILY]).toBeDefined();
          expect(fontList[UNICODE_PDF_FONT_FAMILY]).toContain('normal');
          expect(fontList[UNICODE_PDF_FONT_FAMILY]).toContain('bold');
          expect(bytes.toString('latin1')).toContain(`/${UNICODE_PDF_FONT_FAMILY}`);
        }
      });
    }
  }
});

describe('PDF autoTable RTL wrapping & alignment helpers', () => {
  const fontData = loadTestFontData();

  it('wraps long Arabic cell text before bidi reordering so line 1 keeps the first words', () => {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const ctx = createRenderContext(doc, { lang: 'ar', fontData });

    const firstWord = 'الشركة';
    const lastWord = 'الألمانية';
    const raw = `${firstWord} التجارية الدولية لتوريد المعدات الصناعية الدقيقة إلى الموانئ ${lastWord}`;
    const wrapped = formatTableCellText(doc, ctx, raw, 30, 4.4, 7.4, 'normal');
    const lines = wrapped.split('\n');

    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(lines[0]).toContain(shapeAndReorderArabicLine(doc, firstWord));
    expect(lines[lines.length - 1]).toContain(
      shapeAndReorderArabicLine(doc, lastWord),
    );
  });

  it('mirrors columnStyles halign onto head and unspanned foot cells without touching colSpan > 1', () => {
    const hook = applyColumnAlignmentToHeadAndFoot({
      0: { halign: 'left' },
      1: { halign: 'right' },
    });

    const headRight = {
      section: 'head',
      column: { index: 1 },
      cell: { colSpan: 1, styles: { halign: 'left' } },
    };
    const footRight = {
      section: 'foot',
      column: { index: 1 },
      cell: { colSpan: 1, styles: { halign: 'left' } },
    };
    const footSpanned = {
      section: 'foot',
      column: { index: 0 },
      cell: { colSpan: 2, styles: { halign: 'center' } },
    };

    hook(headRight as Parameters<typeof hook>[0]);
    hook(footRight as Parameters<typeof hook>[0]);
    hook(footSpanned as Parameters<typeof hook>[0]);

    expect(headRight.cell.styles.halign).toBe('right');
    expect(footRight.cell.styles.halign).toBe('right');
    expect(footSpanned.cell.styles.halign).toBe('center');
  });
});
