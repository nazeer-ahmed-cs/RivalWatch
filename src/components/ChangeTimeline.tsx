import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BadgePercent,
  ExternalLink,
  PackageX,
  Search,
  Sparkles,
  Tag,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { ChangeType, Competitor, PkrDisplayOptions, PriceChange } from '../types';
import {
  PKR_ESTIMATE_FOOTNOTE,
  formatCurrencyPrice,
  formatShortDate,
  getDisplayUrl,
} from '../utils/format';
import { heroImage } from '../utils/imagery';
import { EASE } from './motion';

interface ChangeTimelineProps {
  changes: PriceChange[];
  competitors: Competitor[];
  compact?: boolean;
  pkrDisplay?: PkrDisplayOptions;
  onViewAll?: () => void;
}

function changeMeta(change: PriceChange) {
  switch (change.type) {
    case 'price_drop':
      return {
        label: 'Price drop',
        icon: <ArrowDown className="h-3.5 w-3.5" />,
        wrap: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'price_rise':
      return {
        label: 'Price rise',
        icon: <ArrowUp className="h-3.5 w-3.5" />,
        wrap: 'bg-red-50 text-red-700 border-red-200',
      };
    case 'new_arrival':
      return {
        label: 'New arrival',
        icon: <Sparkles className="h-3.5 w-3.5" />,
        wrap: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      };
    case 'removed_product':
      return {
        label: 'Removed',
        icon: <PackageX className="h-3.5 w-3.5" />,
        wrap: 'bg-stone-100 text-stone-600 border-stone-200',
      };
    case 'new_discount':
      return {
        label: 'New discount',
        icon: <Tag className="h-3.5 w-3.5" />,
        wrap: 'bg-[#881337]/[0.07] text-[#881337] border-[#881337]/20',
      };
    case 'discount_change':
      return {
        label: 'Discount shift',
        icon: <BadgePercent className="h-3.5 w-3.5" />,
        wrap: 'bg-[#c6a15b]/12 text-[#a8843f] border-[#c6a15b]/30',
      };
  }
}

function badgeText(change: PriceChange): string | null {
  if (change.type === 'new_discount') {
    return change.discountPercent ? `${change.discountPercent}% OFF` : 'SALE';
  }
  if (change.type === 'discount_change') {
    return change.previousDiscountPercent && change.discountPercent
      ? `${change.previousDiscountPercent}% → ${change.discountPercent}%`
      : change.discountPercent
        ? `${change.discountPercent}% OFF`
        : 'SALE';
  }
  return null;
}

export function ChangeTimeline({
  changes,
  competitors,
  compact = false,
  pkrDisplay,
  onViewAll,
}: ChangeTimelineProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCompetitor, setSelectedCompetitor] = useState('all');
  const [selectedType, setSelectedType] = useState<'all' | ChangeType>('all');
  const [showLowConfidence, setShowLowConfidence] = useState(false);

  const competitorUrlById = useMemo(() => {
    const map = new Map<string, string>();
    for (const comp of competitors) {
      map.set(comp.id, comp.url);
    }
    return map;
  }, [competitors]);

  const lowConfidenceCount = useMemo(
    () => changes.filter((change) => Boolean(change.lowConfidence)).length,
    [changes]
  );
  const highConfidenceCount = changes.length - lowConfidenceCount;
  const hiddenLowConfidence = !showLowConfidence && lowConfidenceCount > 0;

  const filteredChanges = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return changes.filter((change) => {
      if (change.lowConfidence && !showLowConfidence) {
        return false;
      }
      if (selectedCompetitor !== 'all' && change.competitorId !== selectedCompetitor) {
        return false;
      }
      if (selectedType !== 'all' && change.type !== selectedType) {
        return false;
      }
      if (q) {
        const haystack = `${change.product} ${change.competitor} ${change.category || ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [changes, compact, searchQuery, selectedCompetitor, selectedType, showLowConfidence]);

  const displayedChanges = compact ? filteredChanges.slice(0, 10) : filteredChanges;

  const filterButtons: Array<{ id: 'all' | ChangeType; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'price_drop', label: 'Price drops' },
    { id: 'price_rise', label: 'Price rises' },
    { id: 'new_discount', label: 'New discounts' },
    { id: 'discount_change', label: 'Discount shifts' },
    { id: 'new_arrival', label: 'New arrivals' },
    { id: 'removed_product', label: 'Removed' },
  ];

  return (
    <section
      aria-labelledby="timeline-heading"
      className="overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-soft"
    >
      <div className="flex flex-col gap-3 border-b border-stone-200/80 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="timeline-heading" className="font-display text-xl font-bold text-stone-900">
            {compact ? 'Recent Changes Feed' : 'All Price & Arrival Changes'}
          </h2>
          <p className="mt-0.5 text-xs text-stone-500 tabular-nums">
            {filteredChanges.length}{' '}
            {filteredChanges.length === 1 ? 'change recorded' : 'changes recorded'}
            {hiddenLowConfidence ? ` · ${lowConfidenceCount} low-confidence hidden` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
          {compact && lowConfidenceCount > 0 && (
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showLowConfidence}
                onChange={(e) => setShowLowConfidence(e.target.checked)}
                className="rounded border-amber-300 text-[#881337] focus:ring-[#881337]"
              />
              <span>Show low confidence ({lowConfidenceCount})</span>
            </label>
          )}
          {compact && onViewAll && highConfidenceCount > 10 && (
            <button
              type="button"
              onClick={onViewAll}
              className="shrink-0 whitespace-nowrap text-xs font-semibold text-[#881337] transition-colors hover:text-[#6d0e2b] cursor-pointer"
            >
              View all {highConfidenceCount} changes →
            </button>
          )}
        </div>
      </div>

      {!compact && (
        <div className="flex flex-col justify-between gap-3 border-b border-stone-200/80 bg-stone-50/70 px-6 py-3.5 xl:flex-row xl:items-center">
          <div className="hide-scrollbar flex flex-wrap items-center gap-1 rounded-lg bg-stone-200/60 p-1">
            {filterButtons.map((btn) => {
              const isActive = selectedType === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setSelectedType(btn.id)}
                  className={`relative shrink-0 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    isActive ? 'text-stone-900' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="filter-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-md bg-white shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{btn.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter product or brand…"
                className="w-full rounded-lg border border-stone-200 bg-white py-1.5 pl-8 pr-3 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#881337] focus:outline-none focus:ring-2 focus:ring-[#881337]/25 sm:w-48"
              />
            </div>

            <select
              aria-label="Filter by competitor"
              value={selectedCompetitor}
              onChange={(e) => setSelectedCompetitor(e.target.value)}
              className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-800 focus:border-[#881337] focus:outline-none focus:ring-2 focus:ring-[#881337]/25"
            >
              <option value="all">All brands</option>
              {competitors.map((comp) => (
                <option key={comp.id} value={comp.id}>
                  {comp.name}
                </option>
              ))}
            </select>

            {lowConfidenceCount > 0 && (
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showLowConfidence}
                  onChange={(e) => setShowLowConfidence(e.target.checked)}
                  className="rounded border-amber-300 text-[#881337] focus:ring-[#881337]"
                />
                <span>Low confidence ({lowConfidenceCount})</span>
              </label>
            )}
          </div>
        </div>
      )}

      {displayedChanges.length === 0 ? (
        <div className="px-6 py-12">
          <div className="mx-auto flex max-w-md flex-col items-center text-center">
            <div className="fashion-frame relative h-28 w-full overflow-hidden rounded-xl">
              <img
                src={heroImage(4, 640, 280)}
                alt="Fashion collection"
                loading="lazy"
                className="h-full w-full object-cover opacity-80"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-stone-950/70 to-transparent" />
            </div>
            <p className="mt-4 text-sm font-medium text-stone-800">
              {changes.length === 0
                ? 'No product or price differences detected yet'
                : hiddenLowConfidence
                  ? 'No high-confidence changes match'
                  : 'No changes match your current filters'}
            </p>
            <p className="mt-1 text-xs text-stone-500">
              {changes.length === 0
                ? 'The first check saves a baseline snapshot for each brand. Run Check now again later to detect new arrivals, price shifts, and discounts.'
                : hiddenLowConfidence
                  ? 'Low-confidence changes are hidden by default. Show low confidence to review them, or clear your filters.'
                  : 'Try clearing the search filter or selecting All brands.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50/50 text-[12px] font-semibold text-stone-500">
                <th className="px-6 py-3">Change</th>
                <th className="px-4 py-3">Product &amp; Brand</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-6 py-3 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              <AnimatePresence initial={false}>
                {displayedChanges.map((change, idx) => {
                  const meta = changeMeta(change);
                  const badge = badgeText(change);
                  const currentText =
                    change.type === 'removed_product'
                      ? formatCurrencyPrice(change.oldPrice, change.currency, pkrDisplay)
                      : formatCurrencyPrice(change.newPrice, change.currency, pkrDisplay);

                  const showWasPrice =
                    change.type !== 'new_arrival' &&
                    change.type !== 'removed_product' &&
                    change.oldPrice !== null &&
                    change.newPrice !== null &&
                    change.oldPrice !== change.newPrice;

                  return (
                    <motion.tr
                      key={change.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.35, ease: EASE, delay: Math.min(idx * 0.03, 0.3) }}
                      className="group transition-colors hover:bg-stone-50/80"
                    >
                      <td className="whitespace-nowrap px-6 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold ${meta.wrap}`}
                        >
                          {meta.icon}
                          {meta.label}
                        </span>
                        {badge && (
                          <span className="ml-1.5 inline-block rounded bg-[#881337]/10 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#881337]">
                            {badge}
                          </span>
                        )}
                        {change.lowConfidence && (
                          <span className="ml-1.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Low confidence
                          </span>
                        )}
                      </td>

                      <td className="min-w-[230px] px-4 py-3.5">
                        <div className="font-medium text-stone-900">
                          {(() => {
                            const safeChangeHref = getDisplayUrl(
                              competitorUrlById.get(change.competitorId),
                              change.url
                            );
                            return safeChangeHref ? (
                              <a
                                href={safeChangeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 hover:text-[#881337]"
                              >
                                <span>{change.product}</span>
                                <ExternalLink className="h-3 w-3 shrink-0 text-stone-400 opacity-0 transition-opacity group-hover:opacity-100" />
                              </a>
                            ) : (
                              change.product
                            );
                          })()}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
                          <span>{change.competitor}</span>
                          {change.category ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{change.category}</span>
                            </>
                          ) : null}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <span
                          className={`font-mono tabular-nums ${
                            currentText === 'Price not shown'
                              ? 'text-xs font-medium text-stone-500'
                              : 'text-sm font-semibold text-stone-900'
                          }`}
                        >
                          {change.type === 'removed_product' ? `Was ${currentText}` : currentText}
                        </span>
                        {showWasPrice && (
                          <span className="mt-0.5 block font-mono text-xs text-stone-500 tabular-nums">
                            (was {formatCurrencyPrice(change.oldPrice, change.currency, pkrDisplay)}
                            {change.discountPercent ? `, ${change.discountPercent}% off` : ''})
                          </span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-6 py-3.5 text-right font-mono text-xs text-stone-500 tabular-nums">
                        {formatShortDate(change.date)}
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      )}

      {displayedChanges.length > 0 && (
        <p className="border-t border-stone-200 bg-stone-50/70 px-6 py-3 text-xs text-stone-500">
          {PKR_ESTIMATE_FOOTNOTE}
        </p>
      )}
    </section>
  );
}
