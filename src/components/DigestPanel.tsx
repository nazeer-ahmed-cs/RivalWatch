import { Sparkles, RotateCw } from 'lucide-react';
import type { DigestReport } from '../types';
import { formatRelativeTime } from '../utils/format';

interface DigestPanelProps {
  digest: DigestReport | null;
  restaurantName: string;
  city: string;
  onRefreshDigest: () => void;
  isRefreshing: boolean;
  hasChanges: boolean;
}

export function DigestPanel({
  digest,
  restaurantName,
  city,
  onRefreshDigest,
  isRefreshing,
  hasChanges,
}: DigestPanelProps) {
  return (
    <section
      aria-labelledby="digest-heading"
      className="bg-white border border-stone-200 rounded-xl p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-stone-100">
        <div>
          <h2
            id="digest-heading"
            className="font-display text-lg font-semibold text-stone-900"
          >
            Latest Competitor Digest
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            <span>{restaurantName || 'Your restaurant'}</span>
            {city ? (
              <>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span>{city}</span>
              </>
            ) : null}
            {digest ? (
              <>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span>Updated {formatRelativeTime(digest.generatedAt)}</span>
              </>
            ) : null}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshDigest}
          disabled={isRefreshing || !hasChanges}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <RotateCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{isRefreshing ? 'Summarizing…' : 'Refresh digest'}</span>
        </button>
      </div>

      <div className="pt-4">
        {digest ? (
          <p className="text-[15px] leading-relaxed text-stone-800 max-w-4xl">
            {digest.summary}
          </p>
        ) : (
          <div className="flex items-start gap-3 text-sm text-stone-600">
            <Sparkles className="w-4 h-4 text-[#E85D04] shrink-0 mt-0.5" />
            <p>
              Run <strong>Check now</strong> to scrape your competitors’ menus and generate a plain-English action digest under 150 words.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
