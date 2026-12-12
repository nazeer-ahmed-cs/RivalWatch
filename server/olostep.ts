import type { ProductItem } from '../src/types.ts';
import { validatePublicHttpUrl } from './urlGuard.ts';

const OLOSTEP_SCRAPES_URL = 'https://api.olostep.com/v1/scrapes';

interface OlostepScrapeResponse {
  id?: string;
  url?: string;
  result?: {
    json_content?: string | Record<string, unknown> | null;
    json_hosted_url?: string | null;
  };
  message?: string;
  error?: string;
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
    throw new Error(
      'OLOSTEP_API_KEY is not configured. Add it in Settings > Secrets to enable live scraping.'
    );
  }
  return key;
}

function normalizeCurrencyCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase();
  if (!upper) return null;
  if (upper === 'RS' || upper === 'RS.' || upper === 'PKR' || upper === '₨') return 'PKR';
  if (upper === 'USD' || upper === '$' || upper === 'US$') return 'USD';
  if (upper === 'GBP' || upper === '£') return 'GBP';
  if (upper === 'EUR' || upper === '€') return 'EUR';
  if (/^[A-Z]{3}$/.test(upper)) return upper;
  return null;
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
  if (/\$|\bUSD\b/i.test(text)) return 'USD';
  if (/€|\bEUR\b/i.test(text)) return 'EUR';
  if (/\bPKR\b|\bRs\.?\b|₨/i.test(text)) return 'PKR';
  return null;
}

function parsePriceValue(raw: unknown): { value: number | null; inferredCurrency: string | null } {
  if (raw === null || raw === undefined) {
    return { value: null, inferredCurrency: null };
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) {
      return { value: null, inferredCurrency: null };
    }
    return { value: Math.round(raw * 100) / 100, inferredCurrency: null };
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return { value: null, inferredCurrency: null };
    const inferredCurrency = inferCurrencyFromText(trimmed);
    const cleaned = trimmed.replace(/,/g, '');
    const match = cleaned.match(/\d+(\.\d+)?/);
    if (!match) return { value: null, inferredCurrency };
    const num = Number(match[0]);
    if (!Number.isFinite(num) || num <= 0) {
      return { value: null, inferredCurrency };
    }
    return { value: Math.round(num * 100) / 100, inferredCurrency };
  }
  return { value: null, inferredCurrency: null };
}

function extractPriceFromKeys(
  record: Record<string, unknown>,
  candidateKeys: string[],
  fallbackPattern: RegExp
): { price: number | null; currency: string | null } {
  for (const key of candidateKeys) {
    if (key in record && record[key] !== undefined && record[key] !== null) {
      const parsed = parsePriceValue(record[key]);
      if (parsed.value !== null) {
        return {
          price: parsed.value,
          currency: parsed.inferredCurrency || inferCurrencyFromKey(key),
        };
      }
    }
  }

  // Fallback scan for any other price-like property name
  for (const [key, val] of Object.entries(record)) {
    if (fallbackPattern.test(key) && val !== undefined && val !== null) {
      const parsed = parsePriceValue(val);
      if (parsed.value !== null) {
        return {
          price: parsed.value,
          currency: parsed.inferredCurrency || inferCurrencyFromKey(key),
        };
      }
    }
  }

  return { price: null, currency: null };
}

function parseDiscountPercent(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0 || raw >= 100) return null;
    return Math.round(raw);
  }
  if (typeof raw === 'string') {
    const match = raw.match(/\d+(\.\d+)?/);
    if (!match) return null;
    const num = Math.round(Number(match[0]));
    if (!Number.isFinite(num) || num <= 0 || num >= 100) return null;
    return num;
  }
  return null;
}

function normalizeProductUrl(rawUrl: unknown, pageUrl: string): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const resolved = new URL(trimmed, pageUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

function normalizeImageUrl(rawImage: unknown, pageUrl: string): string | null {
  if (typeof rawImage === 'string') {
    const trimmed = rawImage.trim();
    if (!trimmed) return null;
    try {
      const resolved = new URL(trimmed, pageUrl);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
        return null;
      }
      return resolved.toString();
    } catch {
      return null;
    }
  }

  if (Array.isArray(rawImage)) {
    for (const entry of rawImage) {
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
        throw new Error('Invalid JSON in json_content');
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

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;

    const rawName = record.name ?? record.title ?? record.product_name;
    const name = typeof rawName === 'string' ? rawName.trim() : '';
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
      typeof rawCategory === 'string' && rawCategory.trim()
        ? rawCategory.trim()
        : 'Apparel';

    const currentExtracted = extractPriceFromKeys(
      record,
      CURRENT_PRICE_KEYS,
      /^(current_?)?price(_[a-z]+)?$|^sale_?price(_[a-z]+)?$/i
    );
    const originalExtracted = extractPriceFromKeys(
      record,
      ORIGINAL_PRICE_KEYS,
      /^(original|was|regular|compare_at|old)_?price(_[a-z]+)?$/i
    );

    const explicitCurrency = normalizeCurrencyCode(
      record.currency ?? record.currency_code
    );
    const currency =
      explicitCurrency ||
      currentExtracted.currency ||
      originalExtracted.currency ||
      null;

    const currentPrice = currentExtracted.price;
    const originalPrice = originalExtracted.price;

    let discountPercent = parseDiscountPercent(
      record.discount_percent ?? record.discount_percentage ?? record.discount ?? record.off_percent
    );

    if (
      discountPercent === null &&
      currentPrice !== null &&
      originalPrice !== null &&
      originalPrice > currentPrice
    ) {
      const computed = Math.round(((originalPrice - currentPrice) / originalPrice) * 100);
      if (computed > 0 && computed < 100) {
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

const SCRAPE_WAIT_ATTEMPTS_MS = [3000, 5000];

async function runOlostepScrape(
  url: string,
  apiKey: string,
  waitBeforeScraping: number,
  signal: AbortSignal
): Promise<ProductItem[]> {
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

  const data = (await response.json().catch(() => ({}))) as OlostepScrapeResponse;

  if (!response.ok) {
    const detail = data.message || data.error || `HTTP ${response.status}`;
    throw new Error(`Olostep scrape failed (${detail})`);
  }

  let jsonContent: string | Record<string, unknown> | null = data.result?.json_content ?? null;

  if (!jsonContent && data.result?.json_hosted_url) {
    const hostedCheck = validatePublicHttpUrl(data.result.json_hosted_url);
    if (hostedCheck.valid) {
      const hostedRes = await fetch(hostedCheck.url, { signal });
      if (hostedRes.ok) {
        jsonContent = await hostedRes.text();
      }
    }
  }

  if (!jsonContent) {
    throw new Error(
      'Olostep returned no structured JSON for this page. Verify the sale or new-arrivals URL loads publicly.'
    );
  }

  try {
    return normalizeExtractedProducts(jsonContent, url);
  } catch {
    throw new Error('Could not parse Olostep json_content into usable product records.');
  }
}

export async function scrapeProductsWithOlostep(targetUrl: string): Promise<{
  products: ProductItem[];
}> {
  const checked = validatePublicHttpUrl(targetUrl);
  if (!checked.valid) {
    throw new Error(checked.error);
  }

  const apiKey = getOlostepApiKey();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 55_000);

  try {
    for (let attempt = 0; attempt < SCRAPE_WAIT_ATTEMPTS_MS.length; attempt++) {
      const products = await runOlostepScrape(
        checked.url,
        apiKey,
        SCRAPE_WAIT_ATTEMPTS_MS[attempt],
        controller.signal
      );

      if (products.length > 0) {
        return { products };
      }
    }

    throw new Error(
      'No usable product records were found on this page. Try a direct collection, sale, or new-arrivals URL.'
    );
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Scrape request timed out after 55 seconds.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
