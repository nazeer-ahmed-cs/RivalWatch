import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Search } from 'lucide-react';
import type { ChangeType, Competitor, PriceChange } from '../types';
import { formatPublishedRs, formatShortDate } from '../utils/format';

interface ChangeTimelineProps {
  changes: PriceChange[];
  competitors: Competitor[];
  compact?: boolean;
  onViewAll?: () => void;
}

function renderChangeIndicator(type: ChangeType) {
  switch (type) {
    case 'price_decrease':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <ArrowDown className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>Price drop</span>
        </span>
      );
    case 'price_increase':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
          <ArrowUp className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
          <span>Price rise</span>
        </span>
      );
    case 'new_item':
      return (
        <span className="inline-block px-1.5 py-0.5 text-[11px] font-bold tracking-wide bg-amber-50 text-amber-800 border border-amber-200 rounded">
          NEW
        </span>
      );
    case 'removed_item':
      return (
        <span className="inline-block px-1.5 py-0.5 text-[11px] font-bold tracking-wide bg-stone-100 text-stone-700 border border-stone-200 rounded">
          REMOVED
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
        const haystack = `${change.item} ${change.competitor} ${change.category || ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [changes, searchQuery, selectedCompetitor, selectedType]);

  const displayedChanges = compact ? filteredChanges.slice(0, 8) : filteredChanges;

  const filterButtons: Array<{ id: 'all' | ChangeType; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'price_decrease', label: 'Price drops' },
    { id: 'price_increase', label: 'Price rises' },
    { id: 'new_item', label: 'New items' },
    { id: 'removed_item', label: 'Removed' },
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
            className="font-display text-lg font-semibold text-stone-900"
          >
            {compact ? 'Recent Price & Menu Changes' : 'Price-Change Timeline'}
          </h2>
          <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
            {filteredChanges.length}{' '}
            {filteredChanges.length === 1 ? 'change recorded' : 'changes recorded'}
          </p>
        </div>

        {compact && onViewAll && changes.length > 8 && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs font-semibold text-[#E85D04] hover:text-[#C2410C] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            View all {changes.length} changes →
          </button>
        )}
      </div>

      {!compact && (
        <div className="px-6 py-3.5 bg-stone-50/70 border-b border-stone-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 rounded-lg">
            {filterButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setSelectedType(btn.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                placeholder="Filter item or rival…"
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-stone-200 rounded-lg text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#E85D04]/30 focus:border-[#E85D04] w-full sm:w-48"
              />
            </div>

            <select
              aria-label="Filter by competitor"
              value={selectedCompetitor}
              onChange={(e) => setSelectedCompetitor(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white border border-stone-200 rounded-lg text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#E85D04]/30 focus:border-[#E85D04]"
            >
              <option value="all">All competitors</option>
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
              ? 'No menu differences detected yet'
              : 'No changes match your current filters'}
          </p>
          <p className="text-xs text-stone-500 mt-1 max-w-md mx-auto">
            {changes.length === 0
              ? 'First checks save a baseline snapshot for each competitor. Run another check later to detect price drops, increases, new items, and removed items.'
              : 'Try clearing the search box or selecting All competitors.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50/50 text-[12px] font-semibold text-stone-500">
                <th className="py-3 px-6">Change</th>
                <th className="py-3 px-4">Item &amp; Competitor</th>
                <th className="py-3 px-4 text-right">Previous</th>
                <th className="py-3 px-4 text-right">Current</th>
                <th className="py-3 px-6 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {displayedChanges.map((change) => {
                const priceDelta =
                  change.oldPrice !== null && change.newPrice !== null
                    ? change.newPrice - change.oldPrice
                    : null;

                const previousDisplay =
                  change.type === 'new_item'
                    ? '—'
                    : formatPublishedRs(change.oldPrice);

                const currentDisplay =
                  change.type === 'removed_item'
                    ? '—'
                    : formatPublishedRs(change.newPrice);

                return (
                  <tr
                    key={change.id}
                    className="hover:bg-stone-50/80 transition-colors"
                  >
                    <td className="py-3.5 px-6 whitespace-nowrap">
                      {renderChangeIndicator(change.type)}
                    </td>

                    <td className="py-3.5 px-4 min-w-[220px]">
                      <div className="font-medium text-stone-900">{change.item}</div>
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

                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-stone-500 whitespace-nowrap">
                      {previousDisplay}
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div
                        className={`font-mono tabular-nums text-sm ${
                          change.type !== 'removed_item' && change.newPrice === null
                            ? 'text-xs font-medium text-stone-500'
                            : 'font-semibold text-stone-900'
                        }`}
                      >
                        {currentDisplay}
                      </div>
                      {priceDelta !== null && priceDelta !== 0 && (
                        <div
                          className={`font-mono tabular-nums text-[11px] font-medium ${
                            priceDelta < 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {priceDelta < 0
                            ? `−Rs. ${Math.abs(priceDelta).toLocaleString('en-PK')}`
                            : `+Rs. ${priceDelta.toLocaleString('en-PK')}`}
                        </div>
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
