import { X, ExternalLink, Tag } from 'lucide-react';
import type { Competitor, DailySnapshot } from '../types';
import { formatRs, formatShortDate } from '../utils/format';

interface MenuSnapshotModalProps {
  competitor: Competitor | null;
  snapshot: DailySnapshot | undefined;
  onClose: () => void;
}

export function MenuSnapshotModal({
  competitor,
  snapshot,
  onClose,
}: MenuSnapshotModalProps) {
  if (!competitor || !snapshot) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="snapshot-modal-title"
      className="fixed inset-0 z-50 bg-stone-950/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-stone-200 rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-stone-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3
              id="snapshot-modal-title"
              className="font-display text-lg font-semibold text-stone-900 truncate"
            >
              {competitor.name} — Menu Snapshot
            </h3>
            <p className="text-xs text-stone-500 mt-0.5 flex flex-wrap items-center gap-x-2">
              <span>Captured {formatShortDate(snapshot.date)}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{snapshot.items.length} items</span>
              <span aria-hidden="true">·</span>
              <a
                href={competitor.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-[#E85D04]"
              >
                <span>Source page</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu snapshot"
            className="p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto divide-y divide-stone-100">
          {snapshot.items.map((item, idx) => (
            <div
              key={`${item.name}-${idx}`}
              className="px-6 py-3.5 flex items-start justify-between gap-4 hover:bg-stone-50/70"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-stone-900">{item.name}</p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500 mt-0.5">
                  <span>{item.category || 'Menu'}</span>
                  {item.dealText ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-[#B45309]">
                        <Tag className="w-3 h-3 shrink-0" />
                        <span>{item.dealText}</span>
                      </span>
                    </>
                  ) : null}
                </div>
              </div>

              <span className="font-mono tabular-nums text-sm font-semibold text-stone-900 whitespace-nowrap shrink-0">
                {item.price !== null ? formatRs(item.price) : item.priceText || '—'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
