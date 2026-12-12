import type { ProductItem } from '../src/types.ts';
import { sanitizePlainText, validatePublicHttpsUrl } from './urlGuard.ts';

const OLOSTEP_SCRAPES_URL = 'https://api.olostep.com/v1/scrapes';
const MAX_PRODUCTS_PER_SCRAPE = 100;
const MAX_PRODUCT_NAME_LENGTH = 120;
const MAX_CATEGORY_LENGTH = 60;
const MAX_JSON_CHARS = 2_000_000;
const MAX_RAW_ITEMS = 5_000;
const MAX_PRODUCT_URL_LENGTH = 1_000;
const DEFAULT_OLOSTEP_WAIT_MS = 3_000;
const MIN_OLOSTEP_WAIT_MS = 0;
const MAX_OLOSTEP_WAIT_MS = 10_000;
const SCRAPE_TIMEOUT_MS = 55_000;
const SCRAPE_MAX_ATTEMPTS = 2;

export type ScrapeProgressPhase = 'scraping' | 'extracting';

export interface ScrapeOptions {
  timeoutMs?: number;
  onProgress?: (phase: ScrapeProgressPhase) => void;
}

export function getOlostepWaitMs(): number {
  const raw = process.env.OLOSTEP_WAIT_MS?.trim();
  if (!raw) return DEFAULT_OLOSTEP_WAIT_MS;
  const parsed = Number(raw);
  if (
    !Number.isFinite(parsed) ||
    parsed < MIN_OLOSTEP_WAIT_MS ||
    parsed > MAX_OLOSTEP_WAIT_MS
  ) {
    return DEFAULT_OLOSTEP_WAIT_MS;
  }
  return Math.floor(parsed);
}

interface OlostepScrapeResponse {
  id?: string;
  url?: string;
  result?: {
    json_content?: string | Record<string, unknown> | null;
    json_hosted_url?: string | null;
  };
}

const CURRENT_PRICE_KEYS = [
  'current_price',
  'sale_price',
  'discounted_price',
  'price',
  'current_price_usd',
  'current_price_gbp',
  'current_price_pkr',
  'current_price_rs',
  'price_usd',
  'price_gbp',
  'price_pkr',
  'price_rs',
  'price_eur',
  'amount',
];

const ORIGINAL_PRICE_KEYS = [
  'original_price',
  'was_price',
  'regular_price',
  'compare_at_price',
  'old_price',
  'original_price_usd',
  'original_price_gbp',
  'original_price_pkr',
  'original_price_rs',
  'was_price_usd',
  'was_price_gbp',
  'was_price_pkr',
  'was_price_rs',
];

function getOlostepApiKey(): string {
  const key = process.env.OLOSTEP_API_KEY?.trim();
  if (!key || key === 'MY_OLOSTEP_API_KEY') {
    throw new Error('Scrape service is not configured on the server.');
  }
  return key;
}

export function normalizeCurrencyCode(raw: unknown): {
  valid: boolean;
  code: string | null;
} {
  if (raw === null || raw === undefined) {
    return { valid: true, code: null };
  }
  if (typeof raw !== 'string') {
    return { valid: false, code: null };
  }
  const upper = sanitizePlainText(raw, 16).toUpperCase();
  if (!upper) return { valid: true, code: null };
  const compact = upper.replace(/\s+/g, '');
  if (compact === 'RS' || compact === 'RS.' || compact === 'PKR' || compact === '₨') {
    return { valid: true, code: 'PKR' };
  }
  if (compact === 'USD' || compact === '$' || compact === 'US$') {
    return { valid: true, code: 'USD' };
  }
  if (compact === 'GBP' || compact === '£') {
    return { valid: true, code: 'GBP' };
  }
  if (compact === 'EUR' || compact === '€') {
    return { valid: true, code: 'EUR' };
  }
  if (/^[A-Z]{3}$/.test(upper)) {
    return { valid: true, code: upper };
  }
  return { valid: false, code: null };
}

function inferCurrencyFromKey(key: string): string | null {
  const lower = key.toLowerCase();
  if (lower.endsWith('_usd')) return 'USD';
  if (lower.endsWith('_gbp')) return 'GBP';
  if (lower.endsWith('_eur')) return 'EUR';
  if (lower.endsWith('_pkr') || lower.endsWith('_rs')) return 'PKR';
  return null;
}

function inferCurrencyFromText(text: string): string | null {
  if (/£|\bGBP\b/i.test(text)) return 'GBP';
  if (/(?:US\s*)?\$|\bUSD\b/i.test(text)) return 'USD';
  if (/€|\bEUR\b/i.test(text)) return 'EUR';
  if (/(?:^|\W)(?:PKR|Rs\.?)(?=\s*\d|\b|$)|₨/i.test(text)) return 'PKR';
  return null;
}

export function parsePriceValue(raw: unknown): {
  valid: boolean;
  value: number | null;
  inferredCurrency: string | null;
} {
  if (raw === null || raw === undefined) {
    return { valid: true, value: null, inferredCurrency: null };
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0 || raw > 1_000_000_000) {
      return { valid: false, value: null, inferredCurrency: null };
    }
    if (raw === 0) {
      return { valid: true, value: null, inferredCurrency: null };
    }
    return { valid: true, value: Math.round(raw * 100) / 100, inferredCurrency: null };
  }
  if (typeof raw === 'string') {
    const trimmed = sanitizePlainText(raw, 64);
    if (!trimmed) return { valid: true, value: null, inferredCurrency: null };
    const inferredCurrency = inferCurrencyFromText(trimmed);
    const cleaned = trimmed.replace(/,/g, '');
    const match = cleaned.match(/-?\d+(\.\d+)?/);
    if (!match) return { valid: true, value: null, inferredCurrency };
    const num = Number(match[0]);
    if (!Number.isFinite(num) || num < 0 || num > 1_000_000_000) {
      return { valid: false, value: null, inferredCurrency };
    }
    if (num === 0) {
      return { valid: true, value: null, inferredCurrency };
    }
    return { valid: true, value: Math.round(num * 100) / 100, inferredCurrency };
  }
  return { valid: false, value: null, inferredCurrency: null };
}

function extractPriceFromKeys(
  record: Record<string, unknown>,
  candidateKeys: string[],
  fallbackPattern: RegExp
): { valid: boolean; price: number | null; currency: string | null } {
  for (const key of candidateKeys) {
    if (key in record && record[key] !== undefined && record[key] !== null) {
      const parsed = parsePriceValue(record[key]);
      if (!parsed.valid) {
        return { valid: false, price: null, currency: null };
      }
      if (parsed.value !== null) {
        return {
          valid: true,
          price: parsed.value,
          currency: parsed.inferredCurrency || inferCurrencyFromKey(key),
        };
      }
    }
  }

  for (const [key, val] of Object.entries(record)) {
    if (fallbackPattern.test(key) && val !== undefined && val !== null) {
      const parsed = parsePriceValue(val);
      if (!parsed.valid) {
        return { valid: false, price: null, currency: null };
      }
      if (parsed.value !== null) {
        return {
          valid: true,
          price: parsed.value,
          currency: parsed.inferredCurrency || inferCurrencyFromKey(key),
        };
      }
    }
  }

  return { valid: true, price: null, currency: null };
}

function parseDiscountPercent(raw: unknown): { valid: boolean; value: number | null } {
  if (raw === null || raw === undefined) return { valid: true, value: null };
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0 || raw > 100) {
      return { valid: false, value: null };
    }
    const rounded = Math.round(raw);
    return { valid: true, value: rounded === 0 ? null : rounded };
  }
  if (typeof raw === 'string') {
    const trimmed = sanitizePlainText(raw, 32);
    if (!trimmed) return { valid: true, value: null };
    const match = trimmed.match(/-?\d+(\.\d+)?/);
    if (!match) return { valid: false, value: null };
    const num = Number(match[0]);
    if (!Number.isFinite(num) || num < 0 || num > 100) {
      return { valid: false, value: null };
    }
    const rounded = Math.round(num);
    return { valid: true, value: rounded === 0 ? null : rounded };
  }
  return { valid: false, value: null };
}

function normalizeProductUrl(rawUrl: unknown, pageUrl: string): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = sanitizePlainText(rawUrl, 1000);
  if (!trimmed) return null;
  try {
    const resolved = new URL(trimmed, pageUrl);
    if (resolved.protocol !== 'https:' || resolved.username || resolved.password) {
      return null;
    }
    const normalized = resolved.toString();
    return normalized.length > MAX_PRODUCT_URL_LENGTH ? null : normalized;
  } catch {
    return null;
  }
}

function normalizeImageUrl(rawImage: unknown, pageUrl: string): string | null {
  if (typeof rawImage === 'string') {
    const trimmed = sanitizePlainText(rawImage, 1000);
    if (!trimmed) return null;
    try {
      const resolved = new URL(trimmed, pageUrl);
      if (resolved.protocol !== 'https:' || resolved.username || resolved.password) {
        return null;
      }
      const normalized = resolved.toString();
      return normalized.length > MAX_PRODUCT_URL_LENGTH ? null : normalized;
    } catch {
      return null;
    }
  }

  if (Array.isArray(rawImage)) {
    for (const entry of rawImage.slice(0, 20)) {
      const normalized = normalizeImageUrl(entry, pageUrl);
      if (normalized) return normalized;
    }
    return null;
  }

  if (rawImage && typeof rawImage === 'object') {
    const record = rawImage as Record<string, unknown>;
    return normalizeImageUrl(
      record.image_url ?? record.imageUrl ?? record.url ?? record.src,
      pageUrl
    );
  }

  return null;
}

export function normalizeExtractedProducts(
  rawContent: string | Record<string, unknown> | unknown[],
  pageUrl: string
): ProductItem[] {
  let parsed: unknown = rawContent;

  if (typeof rawContent === 'string') {
    if (rawContent.length > MAX_JSON_CHARS) {
      throw new Error('Structured product payload is too large.');
    }
    const cleaned = rawContent
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      const startIdx = cleaned.indexOf('{');
      const endIdx = cleaned.lastIndexOf('}');
      if (startIdx !== -1 && endIdx > startIdx) {
        parsed = JSON.parse(cleaned.slice(startIdx, endIdx + 1));
      } else {
        throw new Error('Invalid structured product payload.');
      }
    }
  }

  let rawList: unknown[] = [];
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.products)) rawList = obj.products;
    else if (Array.isArray(obj.items)) rawList = obj.items;
    else if (Array.isArray(obj.data)) rawList = obj.data;
  }

  const normalized: ProductItem[] = [];
  const seenKeys = new Set<string>();

  for (const item of rawList.slice(0, MAX_RAW_ITEMS)) {
    if (normalized.length >= MAX_PRODUCTS_PER_SCRAPE) break;
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;

    const rawName = record.name ?? record.title ?? record.product_name;
    const name =
      typeof rawName === 'string'
        ? sanitizePlainText(rawName, MAX_PRODUCT_NAME_LENGTH)
        : '';
    if (!name) continue;

    const productUrl = normalizeProductUrl(
      record.product_url ?? record.url ?? record.link ?? record.href,
      pageUrl
    );

    const imageUrl = normalizeImageUrl(
      record.image_url ??
        record.imageUrl ??
        record.image ??
        record.thumbnail_url ??
        record.thumbnail,
      pageUrl
    );

    const rawCategory = record.category ?? record.collection ?? record.department;
    const category =
      typeof rawCategory === 'string'
        ? sanitizePlainText(rawCategory, MAX_CATEGORY_LENGTH) || 'Apparel'
        : 'Apparel';

    const currentExtracted = extractPriceFromKeys(
      record,
      CURRENT_PRICE_KEYS,
      /^(current_?)?price(_[a-z]+)?$|^sale_?price(_[a-z]+)?$/i
    );
    if (!currentExtracted.valid) continue;

    const originalExtracted = extractPriceFromKeys(
      record,
      ORIGINAL_PRICE_KEYS,
      /^(original|was|regular|compare_at|old)_?price(_[a-z]+)?$/i
    );
    if (!originalExtracted.valid) continue;

    const rawCurrency = record.currency ?? record.currency_code;
    const explicitCurrency = normalizeCurrencyCode(rawCurrency);
    if (!explicitCurrency.valid) continue;

    const rawCurrencyCode =
      explicitCurrency.code ||
      currentExtracted.currency ||
      originalExtracted.currency ||
      null;

    if (rawCurrencyCode !== null && !/^[A-Z]{3}$/.test(rawCurrencyCode)) continue;

    const currentPrice = currentExtracted.price;
    const originalPrice = originalExtracted.price;
    const currency = rawCurrencyCode;

    const parsedDiscount = parseDiscountPercent(
      record.discount_percent ??
        record.discount_percentage ??
        record.discount ??
        record.off_percent
    );
    if (!parsedDiscount.valid) continue;

    let discountPercent = parsedDiscount.value;

    if (
      discountPercent === null &&
      currentPrice !== null &&
      originalPrice !== null &&
      originalPrice > currentPrice
    ) {
      const computed = Math.round(((originalPrice - currentPrice) / originalPrice) * 100);
      if (computed > 0 && computed <= 100) {
        discountPercent = computed;
      }
    }

    const dedupeKey = productUrl
      ? `url:${productUrl.toLowerCase()}`
      : `nc:${name.toLowerCase()}::${category.toLowerCase()}`;

    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    normalized.push({
      name,
      productUrl,
      imageUrl,
      currentPrice,
      originalPrice,
      currency,
      discountPercent,
      category,
    });
  }

  return normalized;
}

async function runOlostepScrape(
  url: string,
  apiKey: string,
  waitBeforeScraping: number,
  signal: AbortSignal,
  onProgress?: (phase: ScrapeProgressPhase) => void
): Promise<ProductItem[]> {
  onProgress?.('scraping');

  const response = await fetch(OLOSTEP_SCRAPES_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      url_to_scrape: url,
      formats: ['json'],
      wait_before_scraping: waitBeforeScraping,
      llm_extract: {
        prompt:
          'Return JSON with a products array. For each product include exactly these keys: name, product_url, image_url (absolute URL of the product photo, or null), current_price (number), original_price (number or null), currency (e.g. USD, GBP, PKR), discount_percent (number or null), category. Use null if not shown. Do not convert currencies.',
      },
    }),
    signal,
  });

  if (!response.ok) {
    console.error(`[olostep] Upstream scrape failed with HTTP ${response.status}`);
    throw new Error('Scrape failed for this competitor.');
  }

  const data = (await response.json().catch(() => ({}))) as OlostepScrapeResponse;

  let jsonContent: string | Record<string, unknown> | null = data.result?.json_content ?? null;

  if (!jsonContent && data.result?.json_hosted_url) {
    const hostedCheck = validatePublicHttpsUrl(data.result.json_hosted_url, {
      maxLength: 2048,
    });
    if (hostedCheck.valid) {
      const hostedRes = await fetch(hostedCheck.url, { signal });
      if (hostedRes.ok) {
        jsonContent = await hostedRes.text();
      }
    }
  }

  if (!jsonContent) {
    throw new Error('Scrape failed for this competitor.');
  }

  onProgress?.('extracting');

  try {
    return normalizeExtractedProducts(jsonContent, url);
  } catch {
    throw new Error('Scrape failed for this competitor.');
  }
}

export async function scrapeProductsWithOlostep(
  targetUrl: string,
  options?: ScrapeOptions
): Promise<{
  products: ProductItem[];
}> {
  const checked = validatePublicHttpsUrl(targetUrl);
  if (!checked.valid) {
    throw new Error(checked.error);
  }

  const apiKey = getOlostepApiKey();
  const waitBeforeScraping = getOlostepWaitMs();
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options?.timeoutMs ?? SCRAPE_TIMEOUT_MS
  );

  try {
    for (let attempt = 0; attempt < SCRAPE_MAX_ATTEMPTS; attempt++) {
      const products = await runOlostepScrape(
        checked.url,
        apiKey,
        waitBeforeScraping,
        controller.signal,
        options?.onProgress
      );

      if (products.length > 0) {
        return { products };
      }
    }

    throw new Error('No usable product records were found for this competitor.');
  } catch (err) {
    if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
      throw new Error('Timed out, try again.');
    }
    if (
      err instanceof Error &&
      (err.message === 'No usable product records were found for this competitor.' ||
        err.message === 'Scrape service is not configured on the server.')
    ) {
      throw err;
    }
    throw new Error('Scrape failed for this competitor.');
  } finally {
    clearTimeout(timeout);
  }
}
