import type { jsPDF } from 'jspdf';

export const UNICODE_PDF_FONT_FAMILY = 'DejaVuSans';

export interface UnicodePdfFontData {
  regularBase64: string;
  boldBase64: string;
}

let cachedFontPromise: Promise<UnicodePdfFontData> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const chunks: string[] = [];

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    chunks.push(String.fromCharCode(...slice));
  }

  return btoa(chunks.join(''));
}

async function fetchFontBase64(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Font yüklenemedi (${url}): HTTP ${res.status}`);
  }
  const buffer = await res.arrayBuffer();
  return arrayBufferToBase64(buffer);
}

/**
 * Lazily fetches and caches DejaVuSans Regular and Bold TTF fonts as base64
 * strings so Unicode / DE / FR / AR PDF exports add zero initial bundle weight.
 */
export function loadUnicodePdfFonts(): Promise<UnicodePdfFontData> {
  if (!cachedFontPromise) {
    cachedFontPromise = Promise.all([
      fetchFontBase64('/fonts/DejaVuSans.ttf'),
      fetchFontBase64('/fonts/DejaVuSans-Bold.ttf'),
    ])
      .then(([regularBase64, boldBase64]) => ({
        regularBase64,
        boldBase64,
      }))
      .catch((error: unknown) => {
        cachedFontPromise = null;
        throw error;
      });
  }
  return cachedFontPromise;
}

/**
 * Registers DejaVuSans Regular & Bold TTF fonts in a jsPDF instance's VFS.
 */
export function registerUnicodePdfFont(
  doc: jsPDF,
  fontData: UnicodePdfFontData,
): string {
  doc.addFileToVFS('DejaVuSans.ttf', fontData.regularBase64);
  doc.addFont('DejaVuSans.ttf', UNICODE_PDF_FONT_FAMILY, 'normal');
  doc.addFileToVFS('DejaVuSans-Bold.ttf', fontData.boldBase64);
  doc.addFont('DejaVuSans-Bold.ttf', UNICODE_PDF_FONT_FAMILY, 'bold');
  return UNICODE_PDF_FONT_FAMILY;
}
