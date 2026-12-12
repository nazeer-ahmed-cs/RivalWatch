import type { CheckSnapshot, PriceChange, ProductItem } from '../src/types.ts';

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeUrlForMatch(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    const paramsToStrip = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'ref'];
    for (const p of paramsToStrip) {
      parsed.searchParams.delete(p);
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '').toLowerCase();
    const query = parsed.searchParams.toString();
    return `${parsed.hostname.toLowerCase()}${cleanPath}${query ? `?${query}` : ''}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

export function getProductMatchKey(product: ProductItem): string {
  if (product.productUrl && product.productUrl.trim()) {
    return `url:${normalizeUrlForMatch(product.productUrl)}`;
  }
  // Only fall back to normalized name + category when URL is missing; never match on name alone
  return `nc:${normalizeText(product.name)}::${normalizeText(product.category || 'apparel')}`;
}

function effectiveDiscountPercent(product: ProductItem): number | null {
  if (product.discountPercent !== null && product.discountPercent > 0) {
    return product.discountPercent;
  }
  if (
    product.originalPrice !== null &&
    product.currentPrice !== null &&
    product.originalPrice > product.currentPrice
  ) {
    const pct = Math.round(((product.originalPrice - product.currentPrice) / product.originalPrice) * 100);
    return pct > 0 && pct < 100 ? pct : null;
  }
  return null;
}

function hasDiscount(product: ProductItem): boolean {
  return (
    effectiveDiscountPercent(product) !== null ||
    (product.originalPrice !== null &&
      product.currentPrice !== null &&
      product.originalPrice > product.currentPrice)
  );
}

function sameCurrency(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  return a.trim().toUpperCase() === b.trim().toUpperCase();
}

export const UNSTABLE_SOURCE_WARNING =
  'Many products changed at once. This page may rotate items. Use a Sale or category page.';

export function isUnstableCheck(
  previousSnapshot: CheckSnapshot | undefined,
  nextSnapshot: CheckSnapshot
): boolean {
  if (
    !previousSnapshot ||
    previousSnapshot.products.length === 0 ||
    nextSnapshot.products.length === 0
  ) {
    return false;
  }

  const prevKeys = new Set(previousSnapshot.products.map(getProductMatchKey));
  const nextKeys = new Set(nextSnapshot.products.map(getProductMatchKey));
  if (nextKeys.size === 0) return false;

  let newCount = 0;
  for (const key of nextKeys) {
    if (!prevKeys.has(key)) {
      newCount += 1;
    }
  }

  return newCount / nextKeys.size > 0.5;
}

export function diffSnapshots(
  previousSnapshot: CheckSnapshot | undefined,
  nextSnapshot: CheckSnapshot
): PriceChange[] {
  if (!previousSnapshot) {
    return [];
  }

  const changes: PriceChange[] = [];
  const prevByKey = new Map<string, ProductItem>();
  for (const prod of previousSnapshot.products) {
    prevByKey.set(getProductMatchKey(prod), prod);
  }

  const nextByKey = new Map<string, ProductItem>();
  for (const prod of nextSnapshot.products) {
    nextByKey.set(getProductMatchKey(prod), prod);
  }

  const changeDate = nextSnapshot.capturedAt;

  for (const [key, nextProd] of nextByKey.entries()) {
    const prevProd = prevByKey.get(key);
    const nextDiscount = effectiveDiscountPercent(nextProd);

    // 1. New arrival
    if (!prevProd) {
      changes.push({
        id: `${nextSnapshot.id}-new-${changes.length}`,
        competitor: nextSnapshot.competitorName,
        competitorId: nextSnapshot.competitorId,
        product: nextProd.name,
        url: nextProd.productUrl,
        category: nextProd.category,
        type: 'new_arrival',
        oldPrice: null,
        newPrice: nextProd.currentPrice,
        currency: nextProd.currency,
        discountPercent: nextDiscount,
        date: changeDate,
      });
      continue;
    }

    const prevDiscount = effectiveDiscountPercent(prevProd);

    // 2. Price drops and rises (ONLY when currency matches and both prices are non-null)
    if (
      sameCurrency(prevProd.currency, nextProd.currency) &&
      prevProd.currentPrice !== null &&
      nextProd.currentPrice !== null &&
      Math.abs(prevProd.currentPrice - nextProd.currentPrice) >= 0.01
    ) {
      const type = nextProd.currentPrice < prevProd.currentPrice ? 'price_drop' : 'price_rise';
      changes.push({
        id: `${nextSnapshot.id}-${type}-${changes.length}`,
        competitor: nextSnapshot.competitorName,
        competitorId: nextSnapshot.competitorId,
        product: nextProd.name,
        url: nextProd.productUrl || prevProd.productUrl,
        category: nextProd.category || prevProd.category,
        type,
        oldPrice: prevProd.currentPrice,
        newPrice: nextProd.currentPrice,
        currency: nextProd.currency,
        discountPercent: nextDiscount,
        previousDiscountPercent: prevDiscount,
        date: changeDate,
      });
    }

    // 3. New discount (original_price or discount_percent newly appeared)
    if (!hasDiscount(prevProd) && hasDiscount(nextProd)) {
      changes.push({
        id: `${nextSnapshot.id}-new-discount-${changes.length}`,
        competitor: nextSnapshot.competitorName,
        competitorId: nextSnapshot.competitorId,
        product: nextProd.name,
        url: nextProd.productUrl || prevProd.productUrl,
        category: nextProd.category || prevProd.category,
        type: 'new_discount',
        oldPrice: nextProd.originalPrice ?? prevProd.currentPrice,
        newPrice: nextProd.currentPrice,
        currency: nextProd.currency || prevProd.currency,
        discountPercent: nextDiscount,
        previousDiscountPercent: null,
        date: changeDate,
      });
    } else if (
      prevDiscount !== null &&
      nextDiscount !== null &&
      prevDiscount !== nextDiscount
    ) {
      // 4. Discount change (e.g. 25% OFF became 40% OFF)
      changes.push({
        id: `${nextSnapshot.id}-discount-change-${changes.length}`,
        competitor: nextSnapshot.competitorName,
        competitorId: nextSnapshot.competitorId,
        product: nextProd.name,
        url: nextProd.productUrl || prevProd.productUrl,
        category: nextProd.category || prevProd.category,
        type: 'discount_change',
        oldPrice: prevProd.currentPrice,
        newPrice: nextProd.currentPrice,
        currency: nextProd.currency || prevProd.currency,
        discountPercent: nextDiscount,
        previousDiscountPercent: prevDiscount,
        date: changeDate,
      });
    }
  }

  // 5. Removed products
  for (const [key, prevProd] of prevByKey.entries()) {
    if (!nextByKey.has(key)) {
      changes.push({
        id: `${nextSnapshot.id}-removed-${changes.length}`,
        competitor: nextSnapshot.competitorName,
        competitorId: nextSnapshot.competitorId,
        product: prevProd.name,
        url: prevProd.productUrl,
        category: prevProd.category,
        type: 'removed_product',
        oldPrice: prevProd.currentPrice,
        newPrice: null,
        currency: prevProd.currency,
        discountPercent: effectiveDiscountPercent(prevProd),
        date: changeDate,
      });
    }
  }

  return changes;
}
