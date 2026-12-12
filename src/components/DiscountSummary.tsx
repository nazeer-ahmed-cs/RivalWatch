import { Crown, Flame, Percent } from 'lucide-react';
import { motion } from 'motion/react';
import type { CheckSnapshot, Competitor } from '../types';
import { AnimatedNumber, EASE } from './motion';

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
      className="relative overflow-hidden rounded-2xl border border-stone-200/90 bg-white p-5 shadow-soft"
    >
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 h-48 w-48 rounded-full bg-[#c6a15b]/12 blur-3xl" />

      <div className="relative flex flex-col gap-2 border-b border-stone-100 pb-4 sm:flex-row sm:items-baseline sm:justify-between">
        <div>
          <h2
            id="discount-summary-heading"
            className="flex items-center gap-2 font-display text-lg font-bold text-stone-900"
          >
            <Flame className="h-5 w-5 text-[#881337]" />
            Who Is Discounting Most
          </h2>
          <p className="mt-0.5 text-xs text-stone-500">
            {anyDiscounts && leader
              ? `${leader.name} leads current markdowns — up to ${leader.maxDiscount}% OFF across ${leader.discountedCount} of ${leader.totalProducts} products.`
              : 'No active percentage markdowns detected in the latest snapshots.'}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 self-start rounded-full bg-[#881337]/[0.06] px-2.5 py-1 text-[11px] font-semibold text-[#881337]">
          <Percent className="h-3 w-3" />
          Live markdown ranking
        </span>
      </div>

      <div className="relative grid grid-cols-1 gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-4">
        {ranked.map((item, idx) => {
          const isLeader = anyDiscounts && idx === 0 && item.discountedCount > 0;
          return (
            <motion.div
              key={item.competitorId}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, ease: EASE, delay: idx * 0.07 }}
              className={`relative overflow-hidden rounded-xl border p-3.5 ${
                isLeader
                  ? 'border-[#881337]/25 bg-gradient-to-br from-[#881337]/[0.06] to-[#c6a15b]/[0.07] shadow-[0_10px_30px_-18px_rgba(136,19,55,0.6)]'
                  : 'border-stone-200/80 bg-stone-50/50'
              }`}
            >
              {isLeader && (
                <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[#881337] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                  <Crown className="h-2.5 w-2.5" /> Leader
                </span>
              )}

              <div className="flex items-center gap-2">
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-md font-mono text-[11px] font-bold ${
                    isLeader ? 'bg-[#881337] text-white' : 'bg-stone-200/80 text-stone-600'
                  }`}
                >
                  {idx + 1}
                </span>
                <span className="truncate text-sm font-semibold text-stone-900">{item.name}</span>
              </div>

              <div className="mt-3 flex items-baseline gap-1">
                <span className="font-mono text-2xl font-bold tabular-nums text-[#881337]">
                  {item.maxDiscount > 0 ? (
                    <>
                      <AnimatedNumber value={item.maxDiscount} />
                      <span className="text-base">%</span>
                    </>
                  ) : (
                    <span className="text-base text-stone-400">0%</span>
                  )}
                </span>
                <span className="text-[11px] font-medium text-stone-500">max off</span>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-200/80">
                <motion.div
                  initial={{ width: 0 }}
                  whileInView={{ width: `${Math.min(100, item.maxDiscount)}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.9, ease: EASE, delay: 0.2 + idx * 0.07 }}
                  className={`h-full rounded-full ${
                    isLeader
                      ? 'bg-gradient-to-r from-[#881337] to-[#c6a15b]'
                      : 'bg-stone-400/70'
                  }`}
                />
              </div>

              <p className="mt-2 text-[11px] text-stone-500 tabular-nums">
                {item.totalProducts === 0
                  ? 'Not scraped yet'
                  : item.discountedCount === 0
                    ? `0 of ${item.totalProducts} discounted`
                    : `${item.discountedCount} of ${item.totalProducts} on sale · Avg ${item.avgDiscount}% OFF`}
              </p>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
