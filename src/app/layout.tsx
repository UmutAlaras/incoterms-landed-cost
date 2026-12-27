import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Incoterms 2020 & Landed Cost | Dış Ticaret Belge Motoru',
  description:
    'Türk KOBİ ihracatçıları için çoklu ürün ve çoklu para birimli EXW, FOB, CIF, DDP maliyet hesaplama, TCMB canlı kur ve EN/DE/FR/AR Proforma Invoice, Commercial Invoice & Packing List PDF platformu.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full bg-slate-50 font-sans text-slate-900 selection:bg-blue-100 selection:text-blue-900">
        {children}
      </body>
    </html>
  );
}
