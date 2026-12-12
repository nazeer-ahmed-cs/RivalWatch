const PKR_EXCHANGE_RATES: Record<string, number> = {
  PKR: 1,
  GBP: 355,
  USD: 278,
  EUR: 300,
  AED: 75.7,
  SAR: 74.1,
  CAD: 200,
  AUD: 180,
  INR: 3.3,
};

export function convertToPkr(
  amount: number | null | undefined,
  currency: string | null | undefined
): { amount: number | null; currency: string | null } {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return {
      amount: null,
      currency: currency ? currency.trim().toUpperCase() : null,
    };
  }

  const cur = currency ? currency.trim().toUpperCase() : '';
  if (!cur || cur === 'PKR') {
    return { amount: Math.round(amount), currency: 'PKR' };
  }

  const rate = PKR_EXCHANGE_RATES[cur];
  if (rate) {
    return { amount: Math.round(amount * rate), currency: 'PKR' };
  }

  return { amount, currency: cur };
}

export function formatCurrencyPrice(
  amount: number | null | undefined,
  currency: string | null | undefined
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return 'Price not shown';
  }

  const converted = convertToPkr(amount, currency);
  if (converted.amount === null) {
    return 'Price not shown';
  }

  if (!converted.currency || converted.currency === 'PKR') {
    const formatted = Number.isInteger(converted.amount)
      ? converted.amount.toLocaleString('en-PK')
      : converted.amount.toLocaleString('en-PK', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
    return `PKR ${formatted}`;
  }

  const formatted = converted.amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${converted.currency} ${formatted}`;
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

export function displayUrl(
  competitorPageUrl: string | null | undefined,
  productUrl: string | null | undefined
): string | null {
  const safeProd = safeHttpsUrl(productUrl);
  if (!safeProd) return null;

  let parsedProduct: URL;
  try {
    parsedProduct = new URL(safeProd);
  } catch {
    return null;
  }

  if (competitorPageUrl === undefined || competitorPageUrl === null) {
    return parsedProduct.toString();
  }

  const safeComp = safeHttpsUrl(competitorPageUrl);
  if (!safeComp) return null;

  let parsedCompetitor: URL;
  try {
    parsedCompetitor = new URL(safeComp);
  } catch {
    return null;
  }

  if (parsedProduct.hostname.toLowerCase() === parsedCompetitor.hostname.toLowerCase()) {
    return parsedProduct.toString();
  }

  try {
    const pathWithQuery = `${parsedProduct.pathname}${parsedProduct.search}${parsedProduct.hash}`;
    const rebuilt = new URL(pathWithQuery, parsedCompetitor.origin);
    return rebuilt.protocol === 'https:' ? rebuilt.toString() : null;
  } catch {
    return null;
  }
}
