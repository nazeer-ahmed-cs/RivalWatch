import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Loader2,
  Package,
  RefreshCw,
  TrendingDown,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { CheckSnapshot, Competitor, CompetitorCheckState } from '../types';
import { brandAvatarClasses, brandCover, brandMonogram } from '../utils/imagery';
import {
  extractHostname,
  formatRelativeTime,
  getDominantCurrency,
  safeHttpsUrl,
} from '../utils/format';
import { AnimatedNumber, EASE } from './motion';

interface CompetitorCardProps {
  competitor: Competitor;
  latestSnapshot: CheckSnapshot | undefined;
  onInspectProducts: (competitor: Competitor) => void;
  onCheckSingle: (competitorId: string) => void;
  isChecking: boolean;
  checkState?: CompetitorCheckState;
}

export function CompetitorCard({
  competitor,
  latestSnapshot,
  onInspectProducts,
  onCheckSingle,
  isChecking,
  checkState,
}: CompetitorCardProps) {
  const productCount = latestSnapshot?.products.length ?? 0;
  const host = extractHostname(competitor.url);
  const dominantCurrency = getDominantCurrency(latestSnapshot?.products ?? []);
  const avatarClasses = brandAvatarClasses(competitor.name);
  const isWorking =
    checkState?.status === 'queued' ||
    checkState?.status === 'scraping' ||
    checkState?.status === 'extracting';
  const statusLabel =
    checkState?.status === 'queued'
      ? 'Queued'
      : checkState?.status === 'scraping'
        ? 'Scraping…'
        : checkState?.status === 'extracting'
          ? 'Extracting products…'
          : checkState?.status === 'saved'
            ? 'Saved'
            : checkState?.status === 'error'
              ? 'Error'
              : null;
  const statusTone =
    checkState?.status === 'error'
      ? 'border-red-200 bg-red-50 text-red-800'
      : checkState?.status === 'saved'
        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
        : 'border-amber-200 bg-amber-50 text-amber-800';

  let maxDiscount = 0;
  let discountedCount = 0;
  for (const product of latestSnapshot?.products ?? []) {
    const discount =
      product.discountPercent && product.discountPercent > 0
        ? product.discountPercent
        : product.originalPrice && product.currentPrice && product.originalPrice > product.currentPrice
          ? Math.round(((product.originalPrice - product.currentPrice) / product.originalPrice) * 100)
          : 0;
    if (discount > 0) {
      discountedCount += 1;
      maxDiscount = Math.max(maxDiscount, discount);
    }
  }

  return (
    <motion.article
      layout
      whileHover={{ y: -6 }}
      transition={{ type: 'spring', stiffness: 300, damping: 24 }}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-soft transition-shadow hover:shadow-lift"
    >
      <div className="relative h-28 overflow-hidden">
        <img
          src={brandCover(competitor.name, 640, 280)}
          alt={`${competitor.name} cover`}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-110"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-stone-950/75 via-stone-950/20 to-transparent" />

        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[11px] font-bold shadow-sm ring-1 ring-white/40 ${avatarClasses}`}
            >
              {brandMonogram(competitor.name)}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="truncate font-display text-base font-bold leading-tight text-white">
                  {competitor.name}
                </h3>
                {dominantCurrency && (
                  <span className="shrink-0 rounded bg-white/20 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur">
                    {dominantCurrency}
                  </span>
                )}
              </div>
              {safeHttpsUrl(competitor.url) ? (
                <a
                  href={safeHttpsUrl(competitor.url)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-center gap-1 text-[11px] text-white/75 transition-colors hover:text-white"
                >
                  <span className="truncate">{host}</span>
                  <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                </a>
              ) : (
                <span className="truncate text-[11px] text-white/75">{host}</span>
              )}
            </div>
          </div>

          <div className="shrink-0 rounded-lg bg-white/15 px-2 py-1 text-right backdrop-blur">
            <span className="block font-mono text-base font-bold leading-none tabular-nums text-white">
              <AnimatedNumber value={competitor.changeCount} />
            </span>
            <span className="mt-0.5 block text-[9px] uppercase tracking-wide text-white/70">
              {competitor.changeCount === 1 ? 'change' : 'changes'}
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-4 p-4">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500/70" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
              </span>
              {formatRelativeTime(competitor.lastCheckedAt)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{productCount} products</span>
          </div>

          {statusLabel && checkState && (
            <div
              role="status"
              aria-live="polite"
              className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusTone}`}
            >
              {checkState.status === 'error' ? (
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              ) : checkState.status === 'saved' ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              ) : checkState.status === 'queued' ? (
                <Clock3 className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              )}
              <span>{statusLabel}</span>
            </div>
          )}

          <div className="mt-3 rounded-xl border border-stone-100 bg-stone-50/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                <TrendingDown className="h-3.5 w-3.5 text-[#a8843f]" />
                Discount pulse
              </span>
              <span className="font-mono text-xs font-bold tabular-nums text-[#881337]">
                {maxDiscount > 0 ? `Up to ${maxDiscount}%` : 'No markdowns'}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-200/80">
              <motion.div
                initial={{ width: 0 }}
                whileInView={{ width: `${Math.min(100, maxDiscount)}%` }}
                viewport={{ once: true }}
                transition={{ duration: 1, ease: EASE, delay: 0.15 }}
                className="h-full rounded-full bg-gradient-to-r from-[#881337] via-[#b45309] to-[#c6a15b]"
              />
            </div>
            <p className="mt-1.5 text-[11px] text-stone-500 tabular-nums">
              {productCount === 0
                ? 'Awaiting first scrape'
                : discountedCount === 0
                  ? `0 of ${productCount} products discounted`
                  : `${discountedCount} of ${productCount} products on sale`}
            </p>
          </div>

          {competitor.unstableWarning && (
            <div
              role="status"
              className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p className="leading-snug">{competitor.unstableWarning}</p>
            </div>
          )}

          {competitor.lastError && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <p className="leading-snug">{competitor.lastError}</p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => onInspectProducts(competitor)}
            disabled={!latestSnapshot}
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-100 px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-900 hover:text-white disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Package className="h-3.5 w-3.5" />
            <span>View products</span>
          </button>

          <button
            type="button"
            onClick={() => onCheckSingle(competitor.id)}
            disabled={isChecking}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:bg-[#881337]/[0.07] hover:text-[#881337] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isWorking ? 'animate-spin' : ''}`} />
            <span>{isWorking ? statusLabel : 'Re-check'}</span>
          </button>
        </div>
      </div>
    </motion.article>
  );
}
