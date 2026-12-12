import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Search } from 'lucide-react';
import type { ChangeType, Competitor, PriceChange } from '../types';
import { formatCurrencyPrice, formatShortDate } from '../utils/format';

interface ChangeTimelineProps {
  changes: PriceChange[];
  competitors: Competitor[];
  compact?: boolean;
  onViewAll?: () => void;
}

function renderChangeIndicator(change: PriceChange) {
  switch (change.type) {
    case 'price_drop':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <ArrowDown className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>Price drop</span>
        </span>
      );
    case 'price_rise':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
          <ArrowUp className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
          <span>Price rise</span>
        </span>
      );
    case 'new_arrival':
      return (
        <span className="inline-block px-1.5 py-0.5 text-[11px] font-bold tracking-wide bg-emerald-50 text-emerald-800 border border-emerald-200 rounded">
          NEW
        </span>
      );
    case 'removed_product':
      return (
        <span className="inline-block px-1.5 py-0.5 text-[11px] font-bold tracking-wide bg-stone-100 text-stone-700 border border-stone-200 rounded">
          REMOVED
        </span>
      );
    case 'new_discount':
      return (
        <span className="inline-block px-1.5 py-0.5 text-[11px] font-bold tracking-wide bg-[#881337]/10 text-[#881337] border border-[#881337]/20 rounded tabular-nums">
          {change.discountPercent ? `${change.discountPercent}% OFF` : 'SALE'}
        </span>
      );
    case 'discount_change':
      return (
        <span className="inline-block px-1.5 py-0.5 text-[11px] font-bold tracking-wide bg-[#881337]/10 text-[#881337] border border-[#881337]/20 rounded tabular-nums">
          {change.previousDiscountPercent && change.discountPercent
            ? `${change.previousDiscountPercent}% → ${change.discountPercent}% OFF`
            : change.discountPercent
              ? `${change.discountPercent}% OFF`
              : 'SALE UPDATE'}
        </span>
      );
  }
}

export function ChangeTimeline({
  changes,
  competitors,
  compact = false,
  onViewAll,
}: ChangeTimelineProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCompetitor, setSelectedCompetitor] = useState('all');
  const [selectedType, setSelectedType] = useState<'all' | ChangeType>('all');

  const filteredChanges = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return changes.filter((change) => {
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
  }, [changes, searchQuery, selectedCompetitor, selectedType]);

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
      className="bg-white border border-stone-200 rounded-xl overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-stone-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2
            id="timeline-heading"
            className="font-display text-xl font-bold text-stone-900"
          >
            {compact ? 'Recent Changes Feed' : 'All Price & Arrival Changes'}
          </h2>
          <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
            {filteredChanges.length}{' '}
            {filteredChanges.length === 1 ? 'change recorded' : 'changes recorded'}
          </p>
        </div>

        {compact && onViewAll && changes.length > 10 && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs font-semibold text-[#881337] hover:text-[#6D0E2B] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            View all {changes.length} changes →
          </button>
        )}
      </div>

      {!compact && (
        <div className="px-6 py-3.5 bg-stone-50/70 border-b border-stone-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 rounded-lg">
            {filterButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setSelectedType(btn.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedType === btn.id
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter product or brand…"
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-stone-200 rounded-lg text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#881337]/25 focus:border-[#881337] w-full sm:w-48"
              />
            </div>

            <select
              aria-label="Filter by competitor"
              value={selectedCompetitor}
              onChange={(e) => setSelectedCompetitor(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white border border-stone-200 rounded-lg text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#881337]/25 focus:border-[#881337]"
            >
              <option value="all">All brands</option>
              {competitors.map((comp) => (
                <option key={comp.id} value={comp.id}>
                  {comp.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {displayedChanges.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm font-medium text-stone-800">
            {changes.length === 0
              ? 'No product or price differences detected yet'
              : 'No changes match your current filters'}
          </p>
          <p className="text-xs text-stone-500 mt-1 max-w-md mx-auto">
            {changes.length === 0
              ? 'The first check saves a baseline snapshot for each brand. Run Check now again later to detect new arrivals, price shifts, and discounts.'
              : 'Try clearing the search filter or selecting All brands.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50/50 text-[12px] font-semibold text-stone-500">
                <th className="py-3 px-6">Change</th>
                <th className="py-3 px-4">Product &amp; Brand</th>
                <th className="py-3 px-4 text-right">Price</th>
                <th className="py-3 px-6 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {displayedChanges.map((change) => {
                const currentText =
                  change.type === 'removed_product'
                    ? formatCurrencyPrice(change.oldPrice, change.currency)
                    : formatCurrencyPrice(change.newPrice, change.currency);

                const showWasPrice =
                  change.type !== 'new_arrival' &&
                  change.type !== 'removed_product' &&
                  change.oldPrice !== null &&
                  change.newPrice !== null &&
                  change.oldPrice !== change.newPrice;

                return (
                  <tr
                    key={change.id}
                    className="hover:bg-stone-50/80 transition-colors"
                  >
                    <td className="py-3.5 px-6 whitespace-nowrap">
                      {renderChangeIndicator(change)}
                    </td>

                    <td className="py-3.5 px-4 min-w-[230px]">
                      <div className="font-medium text-stone-900">
                        {change.url ? (
                          <a
                            href={change.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-[#881337] inline-flex items-center gap-1"
                          >
                            <span>{change.product}</span>
                            <ExternalLink className="w-3 h-3 text-stone-400 shrink-0" />
                          </a>
                        ) : (
                          change.product
                        )}
                      </div>
                      <div className="text-xs text-stone-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span>{change.competitor}</span>
                        {change.category ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{change.category}</span>
                          </>
                        ) : null}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span
                        className={`font-mono tabular-nums text-sm ${
                          currentText === 'Price not shown'
                            ? 'text-xs font-medium text-stone-500'
                            : 'font-semibold text-stone-900'
                        }`}
                      >
                        {change.type === 'removed_product'
                          ? `Was ${currentText}`
                          : currentText}
                      </span>
                      {showWasPrice && (
                        <span className="font-mono tabular-nums text-xs text-stone-500 block mt-0.5">
                          (was {formatCurrencyPrice(change.oldPrice, change.currency)}
                          {change.discountPercent ? `, ${change.discountPercent}% off` : ''})
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-6 text-right font-mono tabular-nums text-xs text-stone-500 whitespace-nowrap">
                      {formatShortDate(change.date)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
