import type { jsPDF } from 'jspdf';
import type {
  Incoterm,
  PackageType,
  PdfLanguage,
  ProductUnit,
  TransportMode,
} from '@/types/trade';

export const PDF_LANGUAGES: Array<{
  code: PdfLanguage;
  label: string;
  nativeLabel: string;
  dir: 'ltr' | 'rtl';
}> = [
  { code: 'en', label: 'EN', nativeLabel: 'English', dir: 'ltr' },
  { code: 'de', label: 'DE', nativeLabel: 'Deutsch', dir: 'ltr' },
  { code: 'fr', label: 'FR', nativeLabel: 'Français', dir: 'ltr' },
  { code: 'ar', label: 'AR', nativeLabel: 'العربية', dir: 'rtl' },
];

export function isRtlLanguage(lang: PdfLanguage): boolean {
  return lang === 'ar';
}

export interface PdfTranslations {
  proformaTitle: string;
  proformaSubtitle: string;
  commercialInvoiceTitle: string;
  commercialInvoiceSubtitle: string;
  packingListTitle: string;
  packingListSubtitle: string;
  proformaNo: string;
  invoiceNo: string;
  packingListNo: string;
  date: string;
  invoiceDate: string;
  validityDate: string;
  proformaRef: string;
  invoicePiRef: string;
  selectedIncoterm: string;
  exporterTitle: string;
  consigneeTitle: string;
  address: string;
  cityCountry: string;
  taxIdVat: string;
  contact: string;
  email: string;
  phone: string;
  commercialTermsTitle: string;
  incoterms2020: string;
  portOfLoading: string;
  portOfDischarge: string;
  countryOfOrigin: string;
  paymentTerms: string;
  estimatedLeadTime: string;
  totalNetWeightKg: string;
  totalGrossWeightKg: string;
  totalVolumeCbm: string;
  itemNo: string;
  description: string;
  hsCode: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  totalAmount: string;
  noLineItems: string;
  goodsSubtotal: string;
  shipmentSummaryTitle: string;
  mode: string;
  currency: string;
  lineItems: string;
  skus: string;
  totalQty: string;
  mixed: string;
  avgPrice: string;
  totalUnitsZero: string;
  unitPriceLabel: string;
  financialSummary: string;
  amount: string;
  grandTotal: string;
  exportPackaging: string;
  exportLogistics: string;
  mainFreight: string;
  cargoInsurance: string;
  destinationHandling: string;
  importCustomsDuty: string;
  importVat: string;
  noteExw: string;
  noteNonExw: string;
  notesTitle: string;
  declarationsTitle: string;
  originDeclaration: string;
  paymentDeclaration: string;
  defaultOriginDeclaration: (origin: string) => string;
  defaultPaymentDeclaration: (terms: string) => string;
  plItem: string;
  plDescriptionMarks: string;
  plPackages: string;
  plDimsCm: string;
  plNetKg: string;
  plGrossKg: string;
  plCbm: string;
  plTotal: string;
  marksPrefix: string;
  hsSummaryTitle: string;
  hsSkus: string;
  hsPackages: string;
  hsNetWeight: string;
  hsGrossWeight: string;
  hsVolume: string;
  packingSummaryTitle: string;
  totalSkus: string;
  totalPackages: string;
  totalNetWeight: string;
  totalGrossWeight: string;
  totalVolumeLabel: string;
  transportMode: string;
  bankDetailsTitle: string;
  bankName: string;
  accountHolder: string;
  iban: string;
  swiftBic: string;
  signatureTitle: string;
  signatureCaption: string;
  footerEngine: string;
  pageOf: (page: number, total: number) => string;
  units: Record<ProductUnit, string>;
  packages: Record<PackageType, string>;
  transportModes: Record<TransportMode, string>;
  riskNotes: Record<Incoterm, string>;
}

export const PDF_TRANSLATIONS: Record<PdfLanguage, PdfTranslations> = {
  en: {
    proformaTitle: 'PROFORMA INVOICE',
    proformaSubtitle: 'Commercial Quotation',
    commercialInvoiceTitle: 'COMMERCIAL INVOICE',
    commercialInvoiceSubtitle: 'Export Customs & Payment Invoice',
    packingListTitle: 'PACKING LIST',
    packingListSubtitle: 'Shipment Weight, Volume & Package Breakdown',
    proformaNo: 'Proforma No',
    invoiceNo: 'Invoice No',
    packingListNo: 'Packing List No',
    date: 'Date',
    invoiceDate: 'Invoice Date',
    validityDate: 'Validity Date',
    proformaRef: 'Proforma Ref.',
    invoicePiRef: 'Invoice / PI Ref.',
    selectedIncoterm: 'Selected Incoterm',
    exporterTitle: 'EXPORTER (SELLER)',
    consigneeTitle: 'CONSIGNEE (BUYER)',
    address: 'Address',
    cityCountry: 'City / Country',
    taxIdVat: 'Tax ID / VAT',
    contact: 'Contact',
    email: 'Email',
    phone: 'Phone',
    commercialTermsTitle: 'COMMERCIAL TERMS & SHIPMENT DETAILS',
    incoterms2020: 'Incoterms® 2020',
    portOfLoading: 'Port of Loading',
    portOfDischarge: 'Port of Discharge',
    countryOfOrigin: 'Country of Origin',
    paymentTerms: 'Payment Terms',
    estimatedLeadTime: 'Estimated Lead Time',
    totalNetWeightKg: 'Total Net Weight (kg)',
    totalGrossWeightKg: 'Total Gross Weight (kg)',
    totalVolumeCbm: 'Total Volume (CBM)',
    itemNo: 'Item No',
    description: 'Description',
    hsCode: 'HS Code',
    quantity: 'Quantity',
    unit: 'Unit',
    unitPrice: 'Unit Price',
    totalAmount: 'Total Amount',
    noLineItems: 'No product line items specified',
    goodsSubtotal: 'Goods Subtotal (EXW basis)',
    shipmentSummaryTitle: 'SHIPMENT & INCOTERMS® SUMMARY',
    mode: 'Mode',
    currency: 'Currency',
    lineItems: 'Line Items',
    skus: 'SKUs',
    totalQty: 'Total Qty',
    mixed: '(mixed)',
    avgPrice: 'Avg. Price',
    totalUnitsZero: 'Total Units: 0',
    unitPriceLabel: 'Unit Price',
    financialSummary: 'FINANCIAL SUMMARY',
    amount: 'Amount',
    grandTotal: 'GRAND TOTAL',
    exportPackaging: 'Export Packaging',
    exportLogistics: 'Export Logistics & Origin Charges (Inland, Customs, THC)',
    mainFreight: 'Main International Freight',
    cargoInsurance: 'Cargo Insurance (110% CIF @',
    destinationHandling: 'Destination Handling & Delivery',
    importCustomsDuty: 'Import Customs Duty',
    importVat: 'Import VAT',
    noteExw:
      'Note: All prices reflect EXW commercial basis (incl. export packaging & profit factor) per Incoterms® 2020. Unit prices display up to 4 decimals where required for line-total accuracy.',
    noteNonExw:
      'Note: Product unit prices reflect EXW commercial basis (incl. export packaging & profit factor). Delivery, freight, insurance & duties are itemized separately to reconcile exactly with the selected Incoterms® 2020 total. Unit prices display up to 4 decimals where required for line-total accuracy.',
    notesTitle: 'NOTES & SPECIAL TERMS',
    declarationsTitle: 'DECLARATIONS (ORIGIN & PAYMENT)',
    originDeclaration: 'Origin Declaration',
    paymentDeclaration: 'Payment Declaration',
    defaultOriginDeclaration: (origin) =>
      `We hereby certify that the goods described in this Commercial Invoice are true, correct, and originate from ${origin}.`,
    defaultPaymentDeclaration: (terms) =>
      `Payment terms: ${terms}. Goods remain the property of the Seller until paid in full.`,
    plItem: 'Item',
    plDescriptionMarks: 'Description & Marks',
    plPackages: 'Packages',
    plDimsCm: 'Dims (cm)',
    plNetKg: 'Net (kg)',
    plGrossKg: 'Gross (kg)',
    plCbm: 'CBM',
    plTotal: 'TOTAL',
    marksPrefix: 'Marks',
    hsSummaryTitle: 'HS CODE SUMMARY',
    hsSkus: 'SKUs',
    hsPackages: 'Packages',
    hsNetWeight: 'Net Weight',
    hsGrossWeight: 'Gross Weight',
    hsVolume: 'Volume',
    packingSummaryTitle: 'PACKING & SHIPMENT SUMMARY',
    totalSkus: 'Total SKUs',
    totalPackages: 'Total Packages',
    totalNetWeight: 'Total Net Weight',
    totalGrossWeight: 'Total Gross Weight',
    totalVolumeLabel: 'Total Volume (CBM)',
    transportMode: 'Transport Mode',
    bankDetailsTitle: 'SELLER BANK DETAILS',
    bankName: 'Bank Name',
    accountHolder: 'Account Holder',
    iban: 'IBAN',
    swiftBic: 'SWIFT / BIC',
    signatureTitle: 'AUTHORIZED SIGNATURE & STAMP',
    signatureCaption: 'Authorized Signature & Company Stamp',
    footerEngine: 'Generated with Incoterms® 2020 & Landed Cost Engine',
    pageOf: (page, total) => `Page ${page} of ${total}`,
    units: {
      pcs: 'Pcs',
      kg: 'kg',
      set: 'Set',
      box: 'Box',
      meter: 'm',
      pallet: 'Pallet',
    },
    packages: {
      carton: 'Carton',
      pallet: 'Pallet',
      crate: 'Crate',
      drum: 'Drum',
      bag: 'Bag',
      roll: 'Roll',
    },
    transportModes: {
      sea: 'Sea Freight',
      air: 'Air Freight',
      road: 'Road Freight',
    },
    riskNotes: {
      EXW: 'Seller delivers goods packed at their premises. Buyer bears all export, freight, insurance, and import risks and costs.',
      FOB: 'Seller handles export clearance and loading onto the vessel at the port of loading. Risk transfers once on board.',
      CIF: 'Seller pays main freight and minimum ICC cargo insurance (110% of CIF value) to the destination port. Risk transfers on board at origin.',
      DDP: 'Seller bears all costs and risks until delivery at destination, including customs duties, import VAT, and inland haulage.',
    },
  },
  de: {
    proformaTitle: 'PROFORMA-RECHNUNG',
    proformaSubtitle: 'Handelsangebot',
    commercialInvoiceTitle: 'HANDELSRECHNUNG',
    commercialInvoiceSubtitle: 'Ausfuhrzoll- und Zahlungsrechnung',
    packingListTitle: 'PACKLISTE',
    packingListSubtitle: 'Gewichts-, Volumen- und Packstückübersicht',
    proformaNo: 'Proforma-Nr.',
    invoiceNo: 'Rechnungs-Nr.',
    packingListNo: 'Packlisten-Nr.',
    date: 'Datum',
    invoiceDate: 'Rechnungsdatum',
    validityDate: 'Gültig bis',
    proformaRef: 'Proforma-Ref.',
    invoicePiRef: 'Rechnung / PI-Ref.',
    selectedIncoterm: 'Gewählter Incoterm',
    exporterTitle: 'EXPORTEUR (VERKÄUFER)',
    consigneeTitle: 'EMPFÄNGER (KÄUFER)',
    address: 'Adresse',
    cityCountry: 'Stadt / Land',
    taxIdVat: 'Steuer- / USt-ID',
    contact: 'Ansprechpartner',
    email: 'E-Mail',
    phone: 'Telefon',
    commercialTermsTitle: 'HANDELSBEDINGUNGEN & VERSANDDETAILS',
    incoterms2020: 'Incoterms® 2020',
    portOfLoading: 'Verladehafen',
    portOfDischarge: 'Löschhafen',
    countryOfOrigin: 'Ursprungsland',
    paymentTerms: 'Zahlungsbedingungen',
    estimatedLeadTime: 'Lieferzeit',
    totalNetWeightKg: 'Nettogesamtgewicht (kg)',
    totalGrossWeightKg: 'Bruttogesamtgewicht (kg)',
    totalVolumeCbm: 'Gesamtvolumen (CBM)',
    itemNo: 'Pos.',
    description: 'Beschreibung',
    hsCode: 'Zolltarifnr.',
    quantity: 'Menge',
    unit: 'Einheit',
    unitPrice: 'Einzelpreis',
    totalAmount: 'Gesamtbetrag',
    noLineItems: 'Keine Produktpositionen angegeben',
    goodsSubtotal: 'Warenwert Zwischensumme (EXW-Basis)',
    shipmentSummaryTitle: 'VERSAND- & INCOTERMS®-ÜBERSICHT',
    mode: 'Verkehr',
    currency: 'Währung',
    lineItems: 'Positionen',
    skus: 'SKU',
    totalQty: 'Gesamtmenge',
    mixed: '(gemischt)',
    avgPrice: 'Ø Preis',
    totalUnitsZero: 'Gesamtmenge: 0',
    unitPriceLabel: 'Einzelpreis',
    financialSummary: 'FINANZÜBERSICHT',
    amount: 'Betrag',
    grandTotal: 'GESAMTBETRAG',
    exportPackaging: 'Exportverpackung',
    exportLogistics: 'Exportlogistik & Ursprungskosten (Vorlauf, Zoll, THC)',
    mainFreight: 'Hauptfracht (International)',
    cargoInsurance: 'Transportversicherung (110% CIF @',
    destinationHandling: 'Empfangsabfertigung & Nachlauf',
    importCustomsDuty: 'Einfuhrzoll',
    importVat: 'Einfuhrumsatzsteuer',
    noteExw:
      'Hinweis: Alle Preise verstehen sich auf EXW-Basis (inkl. Exportverpackung & Gewinnfaktor) gemäß Incoterms® 2020. Einzelpreise werden bei Bedarf mit bis zu 4 Dezimalstellen ausgewiesen.',
    noteNonExw:
      'Hinweis: Produkteinzelpreise basieren auf EXW (inkl. Exportverpackung & Gewinnfaktor). Lieferung, Fracht, Versicherung & Abgaben werden separat ausgewiesen, um exakt mit der Incoterms® 2020 Gesamtsumme übereinzustimmen.',
    notesTitle: 'HINWEISE & BESONDERE BEDINGUNGEN',
    declarationsTitle: 'ERKLÄRUNGEN (URSPRUNG & ZAHLUNG)',
    originDeclaration: 'Ursprungserklärung',
    paymentDeclaration: 'Zahlungserklärung',
    defaultOriginDeclaration: (origin) =>
      `Wir bestätigen, dass die in dieser Handelsrechnung beschriebenen Waren korrekt sind und ihren Ursprung in ${origin} haben.`,
    defaultPaymentDeclaration: (terms) =>
      `Zahlungsbedingungen: ${terms}. Die Ware bleibt bis zur vollständigen Bezahlung Eigentum des Verkäufers.`,
    plItem: 'Pos.',
    plDescriptionMarks: 'Beschreibung & Markierung',
    plPackages: 'Packstücke',
    plDimsCm: 'Maße (cm)',
    plNetKg: 'Netto (kg)',
    plGrossKg: 'Brutto (kg)',
    plCbm: 'CBM',
    plTotal: 'GESAMT',
    marksPrefix: 'Markierung',
    hsSummaryTitle: 'ZOLLTARIFNUMMER-ÜBERSICHT',
    hsSkus: 'Pos.',
    hsPackages: 'Packstücke',
    hsNetWeight: 'Nettogewicht',
    hsGrossWeight: 'Bruttogewicht',
    hsVolume: 'Volumen',
    packingSummaryTitle: 'PACK- & VERSANDÜBERSICHT',
    totalSkus: 'Positionen gesamt',
    totalPackages: 'Packstücke gesamt',
    totalNetWeight: 'Nettogesamtgewicht',
    totalGrossWeight: 'Bruttogesamtgewicht',
    totalVolumeLabel: 'Gesamtvolumen (CBM)',
    transportMode: 'Transportart',
    bankDetailsTitle: 'BANKVERBINDUNG DES VERKÄUFERS',
    bankName: 'Bankname',
    accountHolder: 'Kontoinhaber',
    iban: 'IBAN',
    swiftBic: 'SWIFT / BIC',
    signatureTitle: 'RECHTSVERBINDLICHE UNTERSCHRIFT & STEMPEL',
    signatureCaption: 'Unterschrift & Firmenstempel',
    footerEngine: 'Erstellt mit Incoterms® 2020 & Landed Cost Engine',
    pageOf: (page, total) => `Seite ${page} von ${total}`,
    units: {
      pcs: 'Stk',
      kg: 'kg',
      set: 'Set',
      box: 'Ktn',
      meter: 'm',
      pallet: 'Pal.',
    },
    packages: {
      carton: 'Karton',
      pallet: 'Palette',
      crate: 'Kiste',
      drum: 'Fass',
      bag: 'Sack',
      roll: 'Rolle',
    },
    transportModes: {
      sea: 'Seefracht',
      air: 'Luftfracht',
      road: 'Straßenfracht',
    },
    riskNotes: {
      EXW: 'Verkäufer stellt verpackte Ware ab Werk bereit. Käufer trägt alle Export-, Fracht-, Versicherungs- und Einfuhrrisiken.',
      FOB: 'Verkäufer erledigt Exportzoll und Verladung an Bord im Verschiffungshafen. Gefahrenübergang an Bord.',
      CIF: 'Verkäufer zahlt Hauptfracht und ICC-Mindestversicherung (110% vom CIF-Wert) bis zum Bestimmungshafen.',
      DDP: 'Verkäufer trägt alle Kosten und Risiken bis zum Bestimmungsort inkl. Einfuhrzoll, EUSt und Nachlauf.',
    },
  },
  fr: {
    proformaTitle: 'FACTURE PROFORMA',
    proformaSubtitle: 'Offre Commerciale',
    commercialInvoiceTitle: 'FACTURE COMMERCIALE',
    commercialInvoiceSubtitle: 'Facture Douanière & de Paiement',
    packingListTitle: 'LISTE DE COLISAGE',
    packingListSubtitle: 'Détail des Poids, Volumes & Colis',
    proformaNo: 'N° Proforma',
    invoiceNo: 'N° Facture',
    packingListNo: 'N° Liste',
    date: 'Date',
    invoiceDate: 'Date facture',
    validityDate: 'Date de validité',
    proformaRef: 'Réf. Proforma',
    invoicePiRef: 'Réf. Facture / PI',
    selectedIncoterm: 'Incoterm choisi',
    exporterTitle: 'EXPORTATEUR (VENDEUR)',
    consigneeTitle: 'DESTINATAIRE (ACHETEUR)',
    address: 'Adresse',
    cityCountry: 'Ville / Pays',
    taxIdVat: 'ID Fiscal / TVA',
    contact: 'Contact',
    email: 'E-mail',
    phone: 'Téléphone',
    commercialTermsTitle: 'CONDITIONS COMMERCIALES & EXPÉDITION',
    incoterms2020: 'Incoterms® 2020',
    portOfLoading: 'Port de chargement',
    portOfDischarge: 'Port de déchargement',
    countryOfOrigin: "Pays d'origine",
    paymentTerms: 'Conditions de paiement',
    estimatedLeadTime: 'Délai estimé',
    totalNetWeightKg: 'Poids net total (kg)',
    totalGrossWeightKg: 'Poids brut total (kg)',
    totalVolumeCbm: 'Volume total (CBM)',
    itemNo: 'N°',
    description: 'Désignation',
    hsCode: 'Code SH',
    quantity: 'Quantité',
    unit: 'Unité',
    unitPrice: 'Prix unit.',
    totalAmount: 'Montant total',
    noLineItems: 'Aucun article spécifié',
    goodsSubtotal: 'Sous-total marchandises (base EXW)',
    shipmentSummaryTitle: 'RÉSUMÉ EXPÉDITION & INCOTERMS®',
    mode: 'Mode',
    currency: 'Devise',
    lineItems: 'Lignes',
    skus: 'SKU',
    totalQty: 'Qté totale',
    mixed: '(mixte)',
    avgPrice: 'Prix moy.',
    totalUnitsZero: 'Total unités : 0',
    unitPriceLabel: 'Prix unit.',
    financialSummary: 'RÉCAPITULATIF FINANCIER',
    amount: 'Montant',
    grandTotal: 'TOTAL GÉNÉRAL',
    exportPackaging: 'Emballage export',
    exportLogistics: 'Logistique export & frais départ (Transport, Douane, THC)',
    mainFreight: 'Fret international principal',
    cargoInsurance: 'Assurance transport (110% CIF @',
    destinationHandling: 'Manutention & livraison destination',
    importCustomsDuty: "Droits de douane à l'import",
    importVat: "TVA à l'importation",
    noteExw:
      "Note : Tous les prix sont établis sur base commerciale EXW (emballage export & marge inclus) selon Incoterms® 2020. Jusqu'à 4 décimales pour les prix unitaires si nécessaire.",
    noteNonExw:
      "Note : Les prix unitaires reflètent la base EXW (emballage export & marge inclus). Livraison, fret, assurance et droits sont détaillés séparément pour correspondre exactement au total Incoterms® 2020.",
    notesTitle: 'NOTES & CONDITIONS PARTICULIÈRES',
    declarationsTitle: 'DÉCLARATIONS (ORIGINE & PAIEMENT)',
    originDeclaration: "Déclaration d'origine",
    paymentDeclaration: 'Déclaration de paiement',
    defaultOriginDeclaration: (origin) =>
      `Nous certifions que les marchandises décrites dans cette facture commerciale sont exactes et originaires de ${origin}.`,
    defaultPaymentDeclaration: (terms) =>
      `Conditions de paiement : ${terms}. Les marchandises restent la propriété du vendeur jusqu'au paiement intégral.`,
    plItem: 'N°',
    plDescriptionMarks: 'Désignation & Marques',
    plPackages: 'Colis',
    plDimsCm: 'Dim. (cm)',
    plNetKg: 'Net (kg)',
    plGrossKg: 'Brut (kg)',
    plCbm: 'CBM',
    plTotal: 'TOTAL',
    marksPrefix: 'Marques',
    hsSummaryTitle: 'RÉSUMÉ PAR CODE SH',
    hsSkus: 'Lignes',
    hsPackages: 'Colis',
    hsNetWeight: 'Poids net',
    hsGrossWeight: 'Poids brut',
    hsVolume: 'Volume',
    packingSummaryTitle: "RÉSUMÉ COLISAGE & EXPÉDITION",
    totalSkus: 'Nombre de lignes',
    totalPackages: 'Total colis',
    totalNetWeight: 'Poids net total',
    totalGrossWeight: 'Poids brut total',
    totalVolumeLabel: 'Volume total (CBM)',
    transportMode: 'Mode de transport',
    bankDetailsTitle: 'COORDONNÉES BANCAIRES DU VENDEUR',
    bankName: 'Banque',
    accountHolder: 'Titulaire',
    iban: 'IBAN',
    swiftBic: 'SWIFT / BIC',
    signatureTitle: 'SIGNATURE AUTORISÉE & CACHET',
    signatureCaption: "Signature autorisée & cachet de l'entreprise",
    footerEngine: 'Généré avec Incoterms® 2020 & Landed Cost Engine',
    pageOf: (page, total) => `Page ${page} sur ${total}`,
    units: {
      pcs: 'Pcs',
      kg: 'kg',
      set: 'Ens.',
      box: 'Boîte',
      meter: 'm',
      pallet: 'Pal.',
    },
    packages: {
      carton: 'Carton',
      pallet: 'Palette',
      crate: 'Caisse',
      drum: 'Fût',
      bag: 'Sac',
      roll: 'Rouleau',
    },
    transportModes: {
      sea: 'Fret maritime',
      air: 'Fret aérien',
      road: 'Fret routier',
    },
    riskNotes: {
      EXW: 'Le vendeur met les marchandises emballées à disposition dans ses locaux. Tous frais et risques sont à la charge de l’acheteur.',
      FOB: 'Le vendeur assure le dédouanement export et le chargement à bord au port d’embarquement. Transfert des risques à bord.',
      CIF: 'Le vendeur paie le fret principal et l’assurance ICC minimale (110% de la valeur CIF) jusqu’au port de destination.',
      DDP: 'Le vendeur supporte tous les frais et risques jusqu’à destination, droits de douane, TVA et transport intérieur inclus.',
    },
  },
  ar: {
    proformaTitle: 'فاتورة مبدئية',
    proformaSubtitle: 'عرض سعر تجاري',
    commercialInvoiceTitle: 'فاتورة تجارية',
    commercialInvoiceSubtitle: 'فاتورة تصدير جمركية ودفع',
    packingListTitle: 'قائمة التعبئة',
    packingListSubtitle: 'تفاصيل الوزن والحجم والطرود',
    proformaNo: 'رقم الفاتورة المبدئية',
    invoiceNo: 'رقم الفاتورة',
    packingListNo: 'رقم قائمة التعبئة',
    date: 'التاريخ',
    invoiceDate: 'تاريخ الفاتورة',
    validityDate: 'تاريخ الصلاحية',
    proformaRef: 'مرجع المبدئية',
    invoicePiRef: 'مرجع الفاتورة',
    selectedIncoterm: 'شرط التسليم',
    exporterTitle: 'المصدر (البائع)',
    consigneeTitle: 'المرسل إليه (المشتري)',
    address: 'العنوان',
    cityCountry: 'المدينة / الدولة',
    taxIdVat: 'الرقم الضريبي',
    contact: 'جهة الاتصال',
    email: 'البريد',
    phone: 'الهاتف',
    commercialTermsTitle: 'الشروط التجارية وتفاصيل الشحن',
    incoterms2020: 'Incoterms® 2020',
    portOfLoading: 'ميناء الشحن',
    portOfDischarge: 'ميناء التفريغ',
    countryOfOrigin: 'بلد المنشأ',
    paymentTerms: 'شروط الدفع',
    estimatedLeadTime: 'مدة التسليم التقديرية',
    totalNetWeightKg: 'إجمالي الوزن الصافي (kg)',
    totalGrossWeightKg: 'إجمالي الوزن الإجمالي (kg)',
    totalVolumeCbm: 'إجمالي الحجم (CBM)',
    itemNo: 'رقم',
    description: 'الوصف',
    hsCode: 'الرمز الجمركي',
    quantity: 'الكمية',
    unit: 'الوحدة',
    unitPrice: 'سعر الوحدة',
    totalAmount: 'الإجمالي',
    noLineItems: 'لا توجد بنود منتجات محددة',
    goodsSubtotal: 'المجموع الفرعي للبضائع (EXW)',
    shipmentSummaryTitle: 'ملخص الشحن وشروط التسليم',
    mode: 'النقل',
    currency: 'العملة',
    lineItems: 'البنود',
    skus: 'صنف',
    totalQty: 'إجمالي الكمية',
    mixed: '(متعدد)',
    avgPrice: 'متوسط السعر',
    totalUnitsZero: 'إجمالي الوحدات: 0',
    unitPriceLabel: 'سعر الوحدة',
    financialSummary: 'الملخص المالي',
    amount: 'المبلغ',
    grandTotal: 'الإجمالي النهائي',
    exportPackaging: 'تغليف التصدير',
    exportLogistics: 'خدمات التصدير والشحن الداخلي والجمارك',
    mainFreight: 'الشحن الدولي الرئيسي',
    cargoInsurance: 'تأمين البضائع (110% CIF @',
    destinationHandling: 'مصاريف الوصول والتسليم',
    importCustomsDuty: 'الرسوم الجمركية للاستيراد',
    importVat: 'ضريبة القيمة المضافة للاستيراد',
    noteExw:
      'ملاحظة: جميع الأسعار على أساس EXW شاملة التغليف والربح وفق Incoterms® 2020. تعرض أسعار الوحدات حتى 4 خانات عشرية عند الحاجة.',
    noteNonExw:
      'ملاحظة: تعكس أسعار الوحدات أساس EXW. يتم عرض الشحن والتأمين والجمارك بشكل منفصل لمطابقة إجمالي Incoterms® 2020 بدقة.',
    notesTitle: 'ملاحظات وشروط خاصة',
    declarationsTitle: 'إقرارات المنشأ والدفع',
    originDeclaration: 'إقرار المنشأ',
    paymentDeclaration: 'إقرار الدفع',
    defaultOriginDeclaration: (origin) =>
      `نشهد بأن البضائع الموضحة في هذه الفاتورة التجارية صحيحة ومنشؤها ${origin}.`,
    defaultPaymentDeclaration: (terms) =>
      `شروط الدفع: ${terms}. تبقى البضائع ملكا للبائع حتى السداد الكامل.`,
    plItem: 'رقم',
    plDescriptionMarks: 'الوصف والعلامات',
    plPackages: 'الطرود',
    plDimsCm: 'الأبعاد (cm)',
    plNetKg: 'صافي (kg)',
    plGrossKg: 'إجمالي (kg)',
    plCbm: 'CBM',
    plTotal: 'الإجمالي',
    marksPrefix: 'العلامات',
    hsSummaryTitle: 'ملخص الرموز الجمركية',
    hsSkus: 'البنود',
    hsPackages: 'الطرود',
    hsNetWeight: 'الوزن الصافي',
    hsGrossWeight: 'الوزن الإجمالي',
    hsVolume: 'الحجم',
    packingSummaryTitle: 'ملخص التعبئة والشحن',
    totalSkus: 'عدد الأصناف',
    totalPackages: 'إجمالي الطرود',
    totalNetWeight: 'إجمالي الوزن الصافي',
    totalGrossWeight: 'إجمالي الوزن الإجمالي',
    totalVolumeLabel: 'إجمالي الحجم (CBM)',
    transportMode: 'وسيلة النقل',
    bankDetailsTitle: 'البيانات المصرفية للبائع',
    bankName: 'اسم البنك',
    accountHolder: 'صاحب الحساب',
    iban: 'IBAN',
    swiftBic: 'SWIFT / BIC',
    signatureTitle: 'التوقيع المعتمد والختم',
    signatureCaption: 'التوقيع المعتمد وختم الشركة',
    footerEngine: 'Incoterms® 2020 & Landed Cost Engine',
    pageOf: (page, total) => `${total} / ${page}`,
    units: {
      pcs: 'قطعة',
      kg: 'kg',
      set: 'طقم',
      box: 'صندوق',
      meter: 'm',
      pallet: 'منصة',
    },
    packages: {
      carton: 'كرتون',
      pallet: 'منصة',
      crate: 'صندوق خشبي',
      drum: 'برميل',
      bag: 'كيس',
      roll: 'لفة',
    },
    transportModes: {
      sea: 'شحن بحري',
      air: 'شحن جوي',
      road: 'شحن بري',
    },
    riskNotes: {
      EXW: 'يسلم البائع البضاعة مغلفة في مقره ويتحمل المشتري جميع تكاليف ومخاطر التصدير والشحن والتأمين والاستيراد.',
      FOB: 'يتحمل البائع التخليص الجمركي للتصدير والتحميل على السفينة في ميناء الشحن وتنتقل المخاطر على ظهر السفينة.',
      CIF: 'يدفع البائع الشحن الرئيسي وتأمين البضائع الأدنى بنسبة 110% من قيمة CIF حتى ميناء التفريغ.',
      DDP: 'يتحمل البائع جميع التكاليف والمخاطر حتى الوصول إلى الوجهة بما في ذلك الرسوم الجمركية والضرائب.',
    },
  },
};

export function getPdfTranslations(lang: PdfLanguage): PdfTranslations {
  return PDF_TRANSLATIONS[lang] ?? PDF_TRANSLATIONS.en;
}

const ARABIC_CHAR_REGEX =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LTR_CHAR_REGEX = /[A-Za-z0-9]/;

const COMBINING_MARK_REGEX = /[\u0300-\u036F\u064B-\u065F\u0670]/;

function reverseRtlText(text: string): string {
  const mirrored = text.replace(/[()[\]]/g, (ch) => {
    if (ch === '(') return ')';
    if (ch === ')') return '(';
    if (ch === '[') return ']';
    return '[';
  });
  const clusters: string[] = [];
  for (const ch of Array.from(mirrored)) {
    if (COMBINING_MARK_REGEX.test(ch) && clusters.length > 0) {
      clusters[clusters.length - 1] += ch;
    } else {
      clusters.push(ch);
    }
  }
  return clusters.reverse().join('');
}

function isStrongRtlChar(ch: string): boolean {
  return ARABIC_CHAR_REGEX.test(ch);
}

function isStrongLtrChar(ch: string): boolean {
  return LTR_CHAR_REGEX.test(ch);
}

/**
 * Shapes Arabic letters via jsPDF's processArabic and applies safe bidirectional
 * visual reordering for a single line WITHOUT enabling jsPDF's broken global
 * setR2L(true) flag. Keeps numbers, ISO currencies (EUR 12,450.00), dates,
 * percentages, and Latin terms readable left-to-right.
 */
export function shapeAndReorderArabicLine(doc: jsPDF, line: string): string {
  if (!line || !ARABIC_CHAR_REGEX.test(line)) {
    return line;
  }

  const shaped = doc.processArabic(line);
  const chars = Array.from(shaped);

  // Split into directional runs: rtl | ltr | neutral
  type Run = { kind: 'rtl' | 'ltr' | 'neutral'; text: string };
  const rawRuns: Run[] = [];

  for (const ch of chars) {
    const kind: Run['kind'] = isStrongRtlChar(ch)
      ? 'rtl'
      : isStrongLtrChar(ch)
        ? 'ltr'
        : 'neutral';
    const last = rawRuns[rawRuns.length - 1];
    if (last && last.kind === kind) {
      last.text += ch;
    } else {
      rawRuns.push({ kind, text: ch });
    }
  }

  // Merge neutral runs between two LTR tokens (e.g. "EUR 12,450.00", "2026-03-15", "Incoterms® 2020")
  const mergedRuns: Array<{ kind: 'rtl' | 'ltr'; text: string }> = [];
  for (let i = 0; i < rawRuns.length; i += 1) {
    const run = rawRuns[i];
    if (run.kind === 'neutral') {
      const prevKind = mergedRuns[mergedRuns.length - 1]?.kind;
      const nextKind = rawRuns[i + 1]?.kind;
      const isLtrBridge =
        prevKind === 'ltr' &&
        nextKind === 'ltr' &&
        /^[ ,.\-/:®@+]+$/.test(run.text);
      if (isLtrBridge) {
        mergedRuns[mergedRuns.length - 1].text += run.text;
        continue;
      }
      if (prevKind === 'ltr' && run.text.startsWith('%')) {
        if (nextKind === 'ltr' && /^[%\s]+$/.test(run.text)) {
          mergedRuns[mergedRuns.length - 1].text += run.text;
          continue;
        }
        mergedRuns[mergedRuns.length - 1].text += '%';
        const rest = run.text.slice(1);
        if (rest.length > 0) {
          mergedRuns.push({ kind: 'rtl', text: rest });
        }
        continue;
      }
      if (mergedRuns.length > 0 && mergedRuns[mergedRuns.length - 1].kind === 'rtl') {
        mergedRuns[mergedRuns.length - 1].text += run.text;
      } else {
        mergedRuns.push({ kind: 'rtl', text: run.text });
      }
    } else {
      const prev = mergedRuns[mergedRuns.length - 1];
      if (prev && prev.kind === run.kind) {
        prev.text += run.text;
      } else {
        mergedRuns.push({ kind: run.kind, text: run.text });
      }
    }
  }

  // Visually reverse the run sequence for RTL base direction, reversing chars inside RTL runs only
  return mergedRuns
    .reverse()
    .map((run) => (run.kind === 'rtl' ? reverseRtlText(run.text) : run.text))
    .join('');
}
