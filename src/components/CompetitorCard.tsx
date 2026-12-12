import { AlertTriangle, ExternalLink, Package, RefreshCw } from 'lucide-react';
import type { CheckSnapshot, Competitor } from '../types';
import { extractHostname, formatRelativeTime } from '../utils/format';

interface CompetitorCardProps {
  competitor: Competitor;
  latestSnapshot: CheckSnapshot | undefined;
  onInspectProducts: (competitor: Competitor) => void;
  onCheckSingle: (competitorId: string) => void;
  isChecking: boolean;
}

export function CompetitorCard({
  competitor,
  latestSnapshot,
  onInspectProducts,
  onCheckSingle,
  isChecking,
}: CompetitorCardProps) {
  const productCount = latestSnapshot?.products.length ?? 0;
  const host = extractHostname(competitor.url);

  return (
    <article className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col justify-between gap-4">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-lg font-bold text-stone-900 truncate">
              {competitor.name}
            </h3>
            <a
              href={competitor.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-[#881337] transition-colors mt-0.5 max-w-full"
            >
              <span className="truncate">{host}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>

          <div className="text-right shrink-0">
            <span className="font-mono tabular-nums text-lg font-semibold text-stone-900 block leading-none">
              {competitor.changeCount}
            </span>
            <span className="text-[11px] text-stone-500 mt-1 block">
              {competitor.changeCount === 1 ? 'change' : 'changes'}
            </span>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-stone-100 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
          <span>Checked {formatRelativeTime(competitor.lastCheckedAt)}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{productCount} products</span>
        </div>

        {competitor.lastError && (
          <div
            role="alert"
            className="mt-3 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-800"
          >
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <p className="leading-snug">{competitor.lastError}</p>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => onInspectProducts(competitor)}
          disabled={!latestSnapshot}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Package className="w-3.5 h-3.5" />
          <span>View products</span>
        </button>

        <button
          type="button"
          onClick={() => onCheckSingle(competitor.id)}
          disabled={isChecking}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 hover:text-stone-900 hover:bg-stone-100 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
          <span>Re-check</span>
        </button>
      </div>
    </article>
  );
}
