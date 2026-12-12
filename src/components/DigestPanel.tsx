import { RotateCw, Sparkles, Wand2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { DigestReport } from '../types';
import { formatRelativeTime } from '../utils/format';
import { EASE } from './motion';

interface DigestPanelProps {
  digest: DigestReport | null;
  brandName: string;
  onRefreshDigest: () => void;
  isRefreshing: boolean;
  hasSnapshots: boolean;
}

export function DigestPanel({
  digest,
  brandName,
  onRefreshDigest,
  isRefreshing,
  hasSnapshots,
}: DigestPanelProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: EASE }}
      aria-labelledby="digest-heading"
      className="relative overflow-hidden rounded-2xl border border-[#881337]/12 bg-gradient-to-br from-white via-[#fdf7f8] to-[#f8efe6] p-6 shadow-soft"
    >
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#881337]/10 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px animate-gradient bg-[linear-gradient(90deg,transparent,#881337,#c6a15b,transparent)]" />

      <div className="relative flex flex-col gap-3 border-b border-[#881337]/10 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <motion.span
            animate={{ rotate: [0, 8, -6, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#881337] to-[#6d0e2b] text-white shadow-glow"
          >
            <Sparkles className="h-5 w-5" />
          </motion.span>
          <div>
            <div className="flex items-center gap-2">
              <h2 id="digest-heading" className="font-display text-xl font-bold text-stone-900">
                Latest Digest
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#c6a15b]/40 bg-[#c6a15b]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#a8843f]">
                <Wand2 className="h-2.5 w-2.5" /> AI
              </span>
            </div>
            <p className="mt-0.5 text-xs text-stone-500">
              <span>{brandName || 'Your fashion brand'}</span>
              {digest ? (
                <>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span>Updated {formatRelativeTime(digest.generatedAt)}</span>
                </>
              ) : null}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefreshDigest}
          disabled={isRefreshing || !hasSnapshots}
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-stone-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-[#881337]/30 hover:text-[#881337] disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto cursor-pointer"
        >
          <RotateCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{isRefreshing ? 'Summarizing…' : 'Refresh digest'}</span>
        </button>
      </div>

      <div className="relative pt-4">
        <AnimatePresence mode="wait">
          {digest ? (
            <motion.div
              key={digest.generatedAt}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.5, ease: EASE }}
              className="relative pl-4"
            >
              <span className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-gradient-to-b from-[#881337] via-[#b45309] to-[#c6a15b]" />
              <p className="max-w-4xl text-[15px] leading-relaxed text-stone-800">
                {digest.summary}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
                <span className="inline-flex items-center gap-1 rounded-full bg-stone-900/[0.04] px-2 py-0.5 font-medium">
                  <Sparkles className="h-3 w-3 text-[#a8843f]" />
                  {digest.changeCount} change{digest.changeCount === 1 ? '' : 's'} summarized
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-stone-900/[0.04] px-2 py-0.5 font-medium">
                  Suggested actions included
                </span>
              </div>
            </motion.div>
          ) : (
            <div className="flex items-start gap-3 text-sm text-stone-600">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#881337]" />
              <p>
                Run <strong>Check now</strong> to scrape your competitors’ sale and new-arrival pages
                and generate a plain-English digest under 150 words.
              </p>
            </div>
          )}
        </AnimatePresence>
      </div>
    </motion.section>
  );
}
