import type { CheckSnapshot, Competitor } from '../types';

interface DiscountSummaryProps {
  competitors: Competitor[];
  snapshots: CheckSnapshot[];
}

interface CompetitorDiscountStat {
  competitorId: string;
  name: string;
  totalProducts: number;
  discountedCount: number;
  maxDiscount: number;
  avgDiscount: number;
}

export function DiscountSummary({ competitors, snapshots }: DiscountSummaryProps) {
  const stats: CompetitorDiscountStat[] = competitors.map((comp) => {
    const latest = snapshots
      .filter((s) => s.competitorId === comp.id)
      .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))[0];

    if (!latest) {
      return {
        competitorId: comp.id,
        name: comp.name,
        totalProducts: 0,
        discountedCount: 0,
        maxDiscount: 0,
        avgDiscount: 0,
      };
    }

    const discounts = latest.products
      .map((p) => {
        if (p.discountPercent !== null && p.discountPercent > 0) return p.discountPercent;
        if (
          p.originalPrice !== null &&
          p.currentPrice !== null &&
          p.originalPrice > p.currentPrice
        ) {
          return Math.round(((p.originalPrice - p.currentPrice) / p.originalPrice) * 100);
        }
        return null;
      })
      .filter((d): d is number => d !== null && d > 0);

    const maxDiscount = discounts.length > 0 ? Math.max(...discounts) : 0;
    const avgDiscount =
      discounts.length > 0
        ? Math.round(discounts.reduce((sum, d) => sum + d, 0) / discounts.length)
        : 0;

    return {
      competitorId: comp.id,
      name: comp.name,
      totalProducts: latest.products.length,
      discountedCount: discounts.length,
      maxDiscount,
      avgDiscount,
    };
  });

  const ranked = [...stats].sort((a, b) => {
    if (b.maxDiscount !== a.maxDiscount) return b.maxDiscount - a.maxDiscount;
    if (b.discountedCount !== a.discountedCount) return b.discountedCount - a.discountedCount;
    return b.avgDiscount - a.avgDiscount;
  });

  const leader = ranked[0];
  const anyDiscounts = ranked.some((s) => s.discountedCount > 0);

  if (snapshots.length === 0) return null;

  return (
    <section
      aria-labelledby="discount-summary-heading"
      className="bg-white border border-stone-200 rounded-xl p-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 pb-4 border-b border-stone-100">
        <div>
          <h2
            id="discount-summary-heading"
            className="font-display text-lg font-bold text-stone-900"
          >
            Who Is Discounting Most
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            {anyDiscounts && leader
              ? `${leader.name} leads current markdowns (up to ${leader.maxDiscount}% OFF across ${leader.discountedCount} of ${leader.totalProducts} products).`
              : 'No active percentage markdowns detected in the latest snapshots.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
        {ranked.map((item, idx) => {
          const isLeader = anyDiscounts && idx === 0 && item.discountedCount > 0;
          return (
            <div
              key={item.competitorId}
              className={`p-3.5 rounded-lg border ${
                isLeader
                  ? 'border-[#881337]/30 bg-[#881337]/[0.03]'
                  : 'border-stone-200/80 bg-stone-50/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-stone-900 truncate">
                  {item.name}
                </span>
                {item.maxDiscount > 0 && (
                  <span className="font-mono tabular-nums text-xs font-bold text-[#881337] shrink-0">
                    Up to {item.maxDiscount}% OFF
                  </span>
                )}
              </div>

              <p className="text-xs text-stone-500 mt-1.5 tabular-nums">
                {item.totalProducts === 0
                  ? 'Not scraped yet'
                  : item.discountedCount === 0
                    ? `0 of ${item.totalProducts} discounted`
                    : `${item.discountedCount} of ${item.totalProducts} on sale · Avg ${item.avgDiscount}% OFF`}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
