import type { BrandProfile, PriceChange } from '../src/types.ts';

function formatChangePrice(price: number | null, currency: string | null): string {
  if (price === null || price === undefined) return 'Price not shown';
  const cur = currency ? `${currency} ` : '';
  const formatted =
    currency === 'PKR' ? price.toLocaleString('en-PK') : price.toFixed(2);
  return `${cur}${formatted}`;
}

function pctDrop(change: PriceChange): number {
  if (
    change.oldPrice !== null &&
    change.newPrice !== null &&
    change.oldPrice > 0 &&
    change.newPrice < change.oldPrice
  ) {
    return ((change.oldPrice - change.newPrice) / change.oldPrice) * 100;
  }
  return change.discountPercent ?? 0;
}

function describeChange(change: PriceChange): string {
  const priceNow = formatChangePrice(change.newPrice, change.currency);
  const priceWas = formatChangePrice(change.oldPrice, change.currency);
  switch (change.type) {
    case 'price_drop':
      return `${change.competitor} cut ${change.product} from ${priceWas} to ${priceNow}`;
    case 'price_rise':
      return `${change.competitor} raised ${change.product} from ${priceWas} to ${priceNow}`;
    case 'new_discount':
      return `${change.competitor} put ${change.product} on sale at ${priceNow}${change.discountPercent ? ` (${change.discountPercent}% off)` : ''}`;
    case 'discount_change':
      return `${change.competitor} shifted ${change.product} discount to ${change.discountPercent ?? 0}% (${priceNow})`;
    case 'new_arrival':
      return `${change.competitor} added new arrival ${change.product}${change.newPrice !== null ? ` at ${priceNow}` : ''}`;
    case 'removed_product':
      return `${change.competitor} removed ${change.product}${change.oldPrice !== null ? ` (was ${priceWas})` : ''}`;
    default:
      return `${change.competitor} updated ${change.product}`;
  }
}

function actionFor(changes: PriceChange[]): string {
  const drops = changes.filter((c) => c.type === 'price_drop' || c.type === 'new_discount' || c.type === 'discount_change');
  const rises = changes.filter((c) => c.type === 'price_rise');
  const arrivals = changes.filter((c) => c.type === 'new_arrival');

  const biggestDrop = [...drops].sort((a, b) => pctDrop(b) - pctDrop(a))[0];
  if (biggestDrop) {
    const pct = Math.round(pctDrop(biggestDrop));
    const target = pct > 0 ? `${pct}%` : 'a similar';
    return `Action: review ${biggestDrop.competitor}'s ${biggestDrop.category || 'comparable'} pricing and consider a ${target} promo or bundle on matching lines to protect share.`;
  }
  if (rises.length > 0) {
    return `Action: hold or spotlight your value pricing on comparable items while ${rises[0].competitor} tests higher prices.`;
  }
  if (arrivals.length > 0) {
    return `Action: refresh your merchandising and highlight similar new arrivals to match ${arrivals[0].competitor}'s momentum.`;
  }
  return 'Action: monitor the next check for follow-up moves before changing prices.';
}

export async function generateDigestFromChanges(
  profile: BrandProfile,
  changes: PriceChange[]
): Promise<string> {
  if (changes.length === 0) {
    return 'No new arrivals, price shifts, or discount changes were detected across your tracked fashion brands in the latest check.';
  }

  const counts = {
    new_arrival: 0,
    removed_product: 0,
    price_drop: 0,
    price_rise: 0,
    new_discount: 0,
    discount_change: 0,
  };
  for (const c of changes) counts[c.type]++;

  const parts: string[] = [];
  if (counts.price_drop) parts.push(`${counts.price_drop} price drop${counts.price_drop === 1 ? '' : 's'}`);
  if (counts.new_discount) parts.push(`${counts.new_discount} new discount${counts.new_discount === 1 ? '' : 's'}`);
  if (counts.discount_change) parts.push(`${counts.discount_change} discount shift${counts.discount_change === 1 ? '' : 's'}`);
  if (counts.price_rise) parts.push(`${counts.price_rise} price rise${counts.price_rise === 1 ? '' : 's'}`);
  if (counts.new_arrival) parts.push(`${counts.new_arrival} new arrival${counts.new_arrival === 1 ? '' : 's'}`);
  if (counts.removed_product) parts.push(`${counts.removed_product} removal${counts.removed_product === 1 ? '' : 's'}`);

  const brand = profile.name?.trim() || 'Your brand';
  const competitors = Array.from(new Set(changes.map((c) => c.competitor)));
  const compLabel = competitors.length === 1 ? competitors[0] : `${competitors.length} competitors`;

  const notable = [...changes]
    .sort((a, b) => {
      const score = (c: PriceChange) => {
        if (c.type === 'price_drop' || c.type === 'new_discount' || c.type === 'discount_change') return 100 + pctDrop(c);
        if (c.type === 'price_rise') return 50 + pctDrop({ ...c, oldPrice: c.newPrice, newPrice: c.oldPrice });
        if (c.type === 'new_arrival') return 20;
        return 10;
      };
      return score(b) - score(a);
    })
    .slice(0, 2);

  const lead = `${brand} watch: ${parts.join(', ')} across ${compLabel}.`;
  const detail = notable.map(describeChange).join('. ') + '.';
  const action = actionFor(changes);

  let summary = `${lead} ${detail} ${action}`;
  const words = summary.split(/\s+/).filter(Boolean);
  if (words.length > 150) {
    summary = words.slice(0, 147).join(' ') + '...';
  }
  return summary;
}
