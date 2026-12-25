import type { ExporterProfile, Quote } from '@/types/trade';

export const SAVED_QUOTES_STORAGE_KEY = 'incoterms_saved_quotes_v1';
export const EXPORTER_PROFILE_STORAGE_KEY = 'incoterms_exporter_profile_v1';

export interface QuoteRepository {
  loadAll(): Quote[];
  save(quote: Quote): Quote[];
  duplicate(id: string): { quotes: Quote[]; duplicated: Quote | null };
  remove(id: string): Quote[];
  loadExporterProfile(): ExporterProfile | null;
  saveExporterProfile(profile: ExporterProfile): void;
}

function isBrowser(): boolean {
  return (
    typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
  );
}

function cloneQuote(quote: Quote): Quote {
  if (typeof structuredClone === 'function') {
    return structuredClone(quote);
  }
  return JSON.parse(JSON.stringify(quote)) as Quote;
}

function generateQuoteId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `quote-${crypto.randomUUID()}`;
  }
  return `quote-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function readJson<T>(key: string): T | null {
  if (!isBrowser()) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): boolean {
  if (!isBrowser()) {
    return false;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function buildCopyProformaNo(existing: string): string {
  const base = existing.trim();
  if (!base) {
    return 'COPY';
  }
  const suffix = '-COPY';
  return base.endsWith(suffix) ? base : `${base}${suffix}`;
}

export function loadSavedQuotes(): Quote[] {
  const parsed = readJson<unknown>(SAVED_QUOTES_STORAGE_KEY);
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed.filter(
    (entry): entry is Quote =>
      Boolean(entry) && typeof entry === 'object' && 'id' in entry,
  );
}

export function saveQuoteToStorage(quote: Quote): Quote[] {
  const current = loadSavedQuotes();
  const nowIso = new Date().toISOString();
  const updated: Quote = {
    ...cloneQuote(quote),
    createdAt: quote.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const remaining = current.filter((item) => item.id !== updated.id);
  const next = [updated, ...remaining];
  writeJson(SAVED_QUOTES_STORAGE_KEY, next);
  return next;
}

export function duplicateQuoteInStorage(id: string): {
  quotes: Quote[];
  duplicated: Quote | null;
} {
  const current = loadSavedQuotes();
  const source = current.find((item) => item.id === id);
  if (!source) {
    return { quotes: current, duplicated: null };
  }

  const nowIso = new Date().toISOString();
  const cloned = cloneQuote(source);
  const duplicated: Quote = {
    ...cloned,
    id: generateQuoteId(),
    name: `${cloned.name} (Kopya)`,
    createdAt: nowIso,
    updatedAt: nowIso,
    terms: {
      ...cloned.terms,
      proformaNo: buildCopyProformaNo(cloned.terms.proformaNo),
    },
  };

  const next = [duplicated, ...current];
  writeJson(SAVED_QUOTES_STORAGE_KEY, next);
  return { quotes: next, duplicated };
}

export function deleteQuoteFromStorage(id: string): Quote[] {
  const current = loadSavedQuotes();
  const next = current.filter((item) => item.id !== id);
  writeJson(SAVED_QUOTES_STORAGE_KEY, next);
  return next;
}

export function loadExporterProfile(): ExporterProfile | null {
  const parsed = readJson<unknown>(EXPORTER_PROFILE_STORAGE_KEY);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }
  return parsed as ExporterProfile;
}

export function saveExporterProfile(profile: ExporterProfile): void {
  writeJson(EXPORTER_PROFILE_STORAGE_KEY, profile);
}

export const localStorageQuoteRepository: QuoteRepository = {
  loadAll: loadSavedQuotes,
  save: saveQuoteToStorage,
  duplicate: duplicateQuoteInStorage,
  remove: deleteQuoteFromStorage,
  loadExporterProfile,
  saveExporterProfile,
};
