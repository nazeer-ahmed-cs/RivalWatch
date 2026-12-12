import { ExternalLink, X } from 'lucide-react';
import type { CheckSnapshot, Competitor } from '../types';
import { formatCurrencyPrice, formatShortDate } from '../utils/format';

interface ProductSnapshotModalProps {
  competitor: Competitor | null;
  snapshot: CheckSnapshot | undefined;
  onClose: () => void;
}

export function ProductSnapshotModal({
  competitor,
  snapshot,
  onClose,
}: ProductSnapshotModalProps) {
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
              className="font-display text-xl font-bold text-stone-900 truncate"
            >
              {competitor.name} — Extracted Products
            </h3>
            <p className="text-xs text-stone-500 mt-0.5 flex flex-wrap items-center gap-x-2">
              <span>Captured {formatShortDate(snapshot.capturedAt)}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{snapshot.products.length} products</span>
              <span aria-hidden="true">·</span>
              <a
                href={competitor.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-[#881337]"
              >
                <span>Sale page</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close products snapshot"
            className="p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto divide-y divide-stone-100">
          {snapshot.products.map((product, idx) => (
            <div
              key={`${product.productUrl || product.name}-${idx}`}
              className="px-6 py-3.5 flex items-start justify-between gap-4 hover:bg-stone-50/70"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {product.productUrl ? (
                    <a
                      href={product.productUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-medium text-stone-900 hover:text-[#881337] inline-flex items-center gap-1"
                    >
                      <span>{product.name}</span>
                      <ExternalLink className="w-3 h-3 shrink-0 text-stone-400" />
                    </a>
                  ) : (
                    <p className="text-sm font-medium text-stone-900">{product.name}</p>
                  )}

                  {product.discountPercent !== null && product.discountPercent > 0 && (
                    <span className="px-1.5 py-0.5 text-[11px] font-bold bg-[#881337]/10 text-[#881337] rounded">
                      {product.discountPercent}% OFF
                    </span>
                  )}
                </div>

                <p className="text-xs text-stone-500 mt-0.5">
                  {product.category || 'Apparel'}
                </p>
              </div>

              <div className="text-right shrink-0">
                <span
                  className={`font-mono tabular-nums text-sm whitespace-nowrap block ${
                    product.currentPrice !== null
                      ? 'font-semibold text-stone-900'
                      : 'text-xs font-medium text-stone-500'
                  }`}
                >
                  {formatCurrencyPrice(product.currentPrice, product.currency)}
                </span>
                {product.originalPrice !== null && (
                  <span className="font-mono tabular-nums text-[11px] text-stone-400 line-through block mt-0.5">
                    {formatCurrencyPrice(product.originalPrice, product.currency)}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
