import type { PkrDisplayOptions } from '../types';

export const PKR_ESTIMATE_FOOTNOTE =
  "Prices are scraped in the storefront's currency. PKR amounts are estimates using the rate you entered, and may differ from the store's own Rs price.";

export function parseExchangeRate(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0 || num > 1_000_000) {
    return null;
  }
  return num;
}

export function formatCurrencyPrice(
  amount: number | null | undefined,
  currency: string | null | undefined,
  pkrDisplay?: PkrDisplayOptions
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return 'Price not shown';
  }

  const cur = currency ? currency.trim().toUpperCase() : '';

  if (!cur || cur === 'PKR') {
    const formatted = Number.isInteger(amount)
      ? amount.toLocaleString('en-US')
      : amount.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
    if (cur === 'PKR' && pkrDisplay?.enabled) {
      return `Rs. ${formatted}`;
    }
    return `${cur || 'PKR'} ${formatted}`;
  }

  const formatted = amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const base = `${cur} ${formatted}`;

  if (pkrDisplay?.enabled && (cur === 'USD' || cur === 'GBP')) {
    const rate = pkrDisplay.rates[cur];
    if (rate !== null && Number.isFinite(rate) && rate > 0) {
      const approxPkr = Math.round((amount * rate) / 10) * 10;
      return `${base} (about Rs. ${approxPkr.toLocaleString('en-US')} approx.)`;
    }
  }

  return base;
}

export function formatRelativeTime(isoString: string | null): string {
  if (!isoString) return 'Never checked';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Never checked';

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatShortDate(dateOrIso: string): string {
  const normalized = dateOrIso.includes('T') ? dateOrIso : `${dateOrIso}T00:00:00`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return dateOrIso;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function extractHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

export function isHomepageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return cleanPath === '' && !parsed.search;
  } catch {
    return false;
  }
}

export function getDominantCurrency(
  products: ReadonlyArray<{ currency: string | null | undefined }>
): string | null {
  const counts = new Map<string, number>();
  for (const product of products) {
    if (!product.currency) continue;
    const code = product.currency.trim().toUpperCase();
    if (!code) continue;
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  let topCode: string | null = null;
  let topCount = 0;
  for (const [code, count] of counts.entries()) {
    if (count > topCount) {
      topCount = count;
      topCode = code;
    }
  }
  return topCode;
}

export function safeHttpsUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || !trimmed.startsWith('https://')) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function isGinkgoHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'ginkgoretail.net' || lower.endsWith('.ginkgoretail.net');
}

export function getDisplayUrl(
  competitorPageUrl: string | null | undefined,
  productUrl: string | null | undefined
): string | null {
  const safeComp = safeHttpsUrl(competitorPageUrl);
  if (!safeComp) return null;

  let parsedCompetitor: URL;
  try {
    parsedCompetitor = new URL(safeComp);
  } catch {
    return null;
  }

  const competitorFallback = isGinkgoHost(parsedCompetitor.hostname)
    ? null
    : parsedCompetitor.toString();

  const safeProd = safeHttpsUrl(productUrl);
  if (!safeProd) {
    return competitorFallback;
  }

  let parsedProduct: URL;
  try {
    parsedProduct = new URL(safeProd);
  } catch {
    return competitorFallback;
  }

  if (parsedProduct.hostname.toLowerCase() === parsedCompetitor.hostname.toLowerCase()) {
    if (isGinkgoHost(parsedProduct.hostname)) {
      return competitorFallback;
    }
    return parsedProduct.toString();
  }

  if (!parsedProduct.pathname || parsedProduct.pathname === '/') {
    return competitorFallback;
  }

  try {
    const rebuilt = new URL(parsedProduct.pathname, parsedCompetitor.origin);
    if (rebuilt.protocol !== 'https:' || isGinkgoHost(rebuilt.hostname)) {
      return competitorFallback;
    }
    return rebuilt.toString();
  } catch {
    return competitorFallback;
  }
}

