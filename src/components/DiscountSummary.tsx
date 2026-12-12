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
  percentOnSale: number;
  rawAverageDiscount: number;
  displayAvgDiscount: string;
  deepestDiscount: number;
}

export function DiscountSummary({ competitors, snapshots }: DiscountSummaryProps) {
  if (snapshots.length === 0) return null;

  const stats: CompetitorDiscountStat[] = competitors.map((comp) => {
    const latest = snapshots
      .filter((s) => s.competitorId === comp.id)
      .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))[0];

    if (!latest || latest.products.length === 0) {
      return {
        competitorId: comp.id,
        name: comp.name,
        totalProducts: 0,
        discountedCount: 0,
        percentOnSale: 0,
        rawAverageDiscount: 0,
        displayAvgDiscount: '0%',
        deepestDiscount: 0,
      };
    }

    const totalProducts = latest.products.length;
    const perProductDiscounts = latest.products.map((p) => {
      if (p.discountPercent !== null && p.discountPercent > 0) {
        return p.discountPercent;
      }
      if (
        p.originalPrice !== null &&
        p.currentPrice !== null &&
        p.originalPrice > p.currentPrice
      ) {
        const pct = Math.round(
          ((p.originalPrice - p.currentPrice) / p.originalPrice) * 100
        );
        return pct > 0 && pct < 100 ? pct : 0;
      }
      return 0; // Products not on sale count as 0%
    });

    const totalDiscountSum = perProductDiscounts.reduce((sum, d) => sum + d, 0);
    const rawAverageDiscount = totalDiscountSum / totalProducts;
    const roundedAvg = Math.round(rawAverageDiscount * 10) / 10;
    const displayAvgDiscount = Number.isInteger(roundedAvg)
      ? `${roundedAvg}%`
      : `${roundedAvg.toFixed(1)}%`;

    const nonZeroDiscounts = perProductDiscounts.filter((d) => d > 0);
    const discountedCount = nonZeroDiscounts.length;
    const percentOnSale = Math.round((discountedCount / totalProducts) * 100);
    const deepestDiscount =
      nonZeroDiscounts.length > 0 ? Math.max(...nonZeroDiscounts) : 0;

    return {
      competitorId: comp.id,
      name: comp.name,
      totalProducts,
      discountedCount,
      percentOnSale,
      rawAverageDiscount,
      displayAvgDiscount,
      deepestDiscount,
    };
  });

  // Rank strictly by average discount across ALL tracked products
  const ranked = [...stats].sort((a, b) => {
    if (b.rawAverageDiscount !== a.rawAverageDiscount) {
      return b.rawAverageDiscount - a.rawAverageDiscount;
    }
    if (b.percentOnSale !== a.percentOnSale) {
      return b.percentOnSale - a.percentOnSale;
    }
    return b.deepestDiscount - a.deepestDiscount;
  });

  const leader = ranked[0];
  const runnerUp = ranked[1];
  const hasAnyDiscount = ranked.some((s) => s.rawAverageDiscount > 0);
  const hasStrictLeader =
    hasAnyDiscount &&
    leader !== undefined &&
    leader.rawAverageDiscount > 0 &&
    (!runnerUp || runnerUp.rawAverageDiscount < leader.rawAverageDiscount);

  const tiedLeaders =
    hasAnyDiscount && leader
      ? ranked.filter((s) => s.rawAverageDiscount === leader.rawAverageDiscount)
      : [];

  return (
    <section
      aria-labelledby="discount-summary-heading"
      className="bg-white border border-stone-200 rounded-xl p-4 md:p-5"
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
            {hasStrictLeader
              ? `${leader.name} leads with ${leader.displayAvgDiscount} average discount across all ${leader.totalProducts} tracked products (${leader.percentOnSale}% on sale, deepest ${leader.deepestDiscount}% off).`
              : hasAnyDiscount && tiedLeaders.length > 1
                ? `${tiedLeaders.map((t) => t.name).join(' and ')} share the highest average discount at ${leader.displayAvgDiscount} across all tracked products.`
                : 'No active percentage markdowns detected across tracked products.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
        {ranked.map((item, idx) => {
          const isLeaderCard = hasStrictLeader && idx === 0;
          return (
            <div
              key={item.competitorId}
              className={`p-3.5 rounded-lg border ${
                isLeaderCard
                  ? 'border-[#881337]/30 bg-[#881337]/[0.03]'
                  : 'border-stone-200/80 bg-stone-50/50'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-stone-900 truncate">
                  {item.name}
                </span>
                <span className="font-mono tabular-nums text-xs font-bold text-[#881337] shrink-0">
                  {item.totalProducts === 0
                    ? '—'
                    : `${item.displayAvgDiscount} avg`}
                </span>
              </div>

              <p className="text-xs text-stone-500 mt-1.5 tabular-nums">
                {item.totalProducts === 0
                  ? 'Not scraped yet'
                  : `${item.percentOnSale}% of products on sale · Deepest ${item.deepestDiscount}% off`}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
