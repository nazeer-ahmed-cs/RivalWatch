import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Minus, Plus, Search, Tag } from 'lucide-react';
import type { ChangeType, Competitor, PriceChange } from '../types';
import { formatRs, formatShortDate } from '../utils/format';

interface ChangeTimelineProps {
  changes: PriceChange[];
  competitors: Competitor[];
  compact?: boolean;
  onViewAll?: () => void;
}

const CHANGE_META: Record<
  ChangeType,
  { label: string; colorClass: string }
> = {
  price_decrease: { label: 'Price drop', colorClass: 'text-emerald-700' },
  price_increase: { label: 'Price rise', colorClass: 'text-red-700' },
  new_item: { label: 'New item', colorClass: 'text-amber-700' },
  removed_item: { label: 'Removed', colorClass: 'text-stone-600' },
  new_deal: { label: 'New deal', colorClass: 'text-[#C2410C]' },
};

function renderTypeIcon(type: ChangeType) {
  switch (type) {
    case 'price_decrease':
      return <ArrowDown className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />;
    case 'price_increase':
      return <ArrowUp className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />;
    case 'new_item':
      return <Plus className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />;
    case 'removed_item':
      return <Minus className="w-4 h-4 text-stone-500 shrink-0" aria-hidden="true" />;
    case 'new_deal':
      return <Tag className="w-4 h-4 text-[#E85D04] shrink-0" aria-hidden="true" />;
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
        const haystack = `${change.item} ${change.competitor} ${change.dealText || ''}`.toLowerCase();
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
    { id: 'new_deal', label: 'New deals' },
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
              ? 'First checks save a baseline snapshot for each competitor. When you check again on a new day, price drops, increases, new items, and deals will appear here.'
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
                const meta = CHANGE_META[change.type];
                const priceDelta =
                  change.oldPrice !== null && change.newPrice !== null
                    ? change.newPrice - change.oldPrice
                    : null;

                return (
                  <tr
                    key={change.id}
                    className="hover:bg-stone-50/80 transition-colors"
                  >
                    <td className="py-3.5 px-6 whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {renderTypeIcon(change.type)}
                        <span className={`text-xs font-semibold ${meta.colorClass}`}>
                          {meta.label}
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 min-w-[220px]">
                      <div className="font-medium text-stone-900">{change.item}</div>
                      <div className="text-xs text-stone-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span>{change.competitor}</span>
                        {change.dealText ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-stone-600">{change.dealText}</span>
                          </>
                        ) : null}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-stone-500 whitespace-nowrap">
                      {formatRs(change.oldPrice)}
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="font-mono tabular-nums text-sm font-semibold text-stone-900">
                        {formatRs(change.newPrice)}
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
