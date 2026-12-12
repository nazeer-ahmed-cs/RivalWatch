import {
  AlertTriangle,
  Lightbulb,
  Loader2,
  RotateCw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { DigestReport } from '../types';
import { formatRelativeTime } from '../utils/format';
import { EASE } from './motion';

interface DigestPanelProps {
  digest: DigestReport | null;
  brandName: string;
  competitorNames?: string[];
  onRefreshDigest: () => void;
  isRefreshing: boolean;
  hasSnapshots: boolean;
  error?: string | null;
}

interface DigestBlock {
  brand: string;
  change: string;
  action: string | null;
}

const ACTION_VERB =
  /^(action:|consider|spotlight|refresh|hold|review|monitor|highlight|push|respond|prepare|bundle|launch|promote|focus|maintain|watch|revisit|test|double|lean|protect|adjust|expand|lock|safeguard)\b/i;

function splitAction(clause: string): { change: string; action: string | null } {
  const actionIndex = clause.search(/\bAction:/i);
  if (actionIndex >= 0) {
    const change = clause
      .slice(0, actionIndex)
      .trim()
      .replace(/[;—–-]\s*$/, '')
      .trim();
    const action = clause.slice(actionIndex).trim();
    return { change, action: action || null };
  }

  const dashParts = clause.split(/\s+[—–]\s+/);
  if (dashParts.length > 1) {
    const last = dashParts[dashParts.length - 1].trim();
    if (ACTION_VERB.test(last)) {
      return { change: dashParts.slice(0, -1).join(' — ').trim(), action: last };
    }
  }

  const semiParts = clause.split(/\s*;\s*/);
  if (semiParts.length > 1) {
    const last = semiParts[semiParts.length - 1].trim();
    if (ACTION_VERB.test(last)) {
      return { change: semiParts.slice(0, -1).join('; ').trim(), action: last };
    }
  }

  return { change: clause.trim(), action: null };
}

function parseDigestSummary(
  summary: string,
  competitorNames: string[]
): { intro: string; blocks: DigestBlock[] } {
  const cleaned = summary.trim();
  if (!cleaned) return { intro: '', blocks: [] };

  const known = competitorNames
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => ({ name, lower: name.toLowerCase() }))
    .sort((a, b) => b.lower.length - a.lower.length);

  const findBrand = (text: string) => {
    const lower = text.toLowerCase();
    return known.find((item) => lower.includes(item.lower))?.name ?? null;
  };

  const join = (existing: string | null, next: string) =>
    existing && existing.length ? `${existing} ${next}` : next;

  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  const blocks: DigestBlock[] = [];
  let intro = '';
  let last: DigestBlock | null = null;

  for (const sentence of sentences) {
    const clauses = sentence
      .split(/\s*;\s*/)
      .map((clause) => clause.trim())
      .filter(Boolean);

    for (const clause of clauses) {
      const stripped = clause.replace(/[.!?]+$/, '').trim();
      if (!stripped) continue;

      const { change, action } = splitAction(stripped);
      const brand = findBrand(stripped);
      const actionOnly = action !== null && change.length === 0;

      if (actionOnly) {
        if (last) {
          last.action = join(last.action, action as string);
        } else {
          intro = join(intro || null, action as string);
        }
        continue;
      }

      if (brand) {
        let block = blocks.find((item) => item.brand === brand);
        if (!block) {
          block = { brand, change: '', action: null };
          blocks.push(block);
        }
        if (change) block.change = join(block.change, change);
        if (action) block.action = join(block.action, action);
        last = block;
        continue;
      }

      if (last) {
        if (change && ACTION_VERB.test(change)) {
          last.action = join(last.action, change);
        } else {
          if (action) last.action = join(last.action, action);
          if (change) last.change = join(last.change, change);
        }
        continue;
      }

      intro = join(intro || null, change);
    }
  }

  return { intro, blocks };
}

export function DigestPanel({
  digest,
  brandName,
  competitorNames = [],
  onRefreshDigest,
  isRefreshing,
  hasSnapshots,
  error,
}: DigestPanelProps) {
  const parsed = digest
    ? parseDigestSummary(digest.summary, competitorNames)
    : { intro: '', blocks: [] as DigestBlock[] };

  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: EASE }}
      aria-labelledby="digest-heading"
      className="relative overflow-hidden rounded-2xl border border-[#881337]/12 bg-gradient-to-br from-white via-[#fdf7f8] to-[#f8efe6] p-4 shadow-soft md:p-6"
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
          className="hidden shrink-0 items-center gap-1.5 self-start rounded-lg border border-stone-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-[#881337]/30 hover:text-[#881337] disabled:cursor-not-allowed disabled:opacity-50 md:inline-flex md:self-auto cursor-pointer"
        >
          <RotateCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>
            {isRefreshing ? 'Writing digest…' : error ? 'Retry digest' : 'Refresh digest'}
          </span>
        </button>
      </div>

      <div className="relative pt-4">
        {error && !isRefreshing && (
          <div
            role="alert"
            className="mb-4 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 sm:flex-row sm:items-start sm:justify-between"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div>
                <p className="font-semibold">Digest could not be written.</p>
                <p className="mt-0.5 leading-snug">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRefreshDigest}
              disabled={!hasSnapshots}
              className="shrink-0 self-start rounded-lg border border-red-200 bg-white/80 px-3 py-1.5 font-semibold text-red-800 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              Retry digest
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {isRefreshing ? (
            <motion.div
              key="digest-skeleton"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: EASE }}
              className="pl-4"
            >
              <div className="flex items-center gap-2 text-sm font-medium text-stone-600">
                <Loader2 className="h-4 w-4 animate-spin text-[#881337]" />
                <span>Writing digest…</span>
              </div>
              <div className="mt-3 space-y-2.5" aria-hidden="true">
                <div className="h-3 w-[92%] animate-pulse rounded-full bg-stone-900/[0.08]" />
                <div className="h-3 w-[84%] animate-pulse rounded-full bg-stone-900/[0.07]" />
                <div className="h-3 w-[65%] animate-pulse rounded-full bg-stone-900/[0.06]" />
              </div>
            </motion.div>
          ) : digest ? (
            <motion.div
              key={digest.generatedAt}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.5, ease: EASE }}
              className="relative"
            >
              {parsed.intro && (
                <p className="mb-3 text-[13px] leading-relaxed text-stone-500 [overflow-wrap:anywhere]">
                  {parsed.intro}
                </p>
              )}

              {parsed.blocks.length > 0 ? (
                <div className="space-y-2.5">
                  {parsed.blocks.map((block) => (
                    <div
                      key={block.brand}
                      className="rounded-xl border border-[#881337]/10 bg-white/70 p-3"
                    >
                      <p className="text-[15px] leading-7 text-stone-800 [overflow-wrap:anywhere]">
                        <span className="font-semibold text-stone-900">{block.brand}</span>
                        {block.change ? <span> — {block.change}</span> : null}
                      </p>
                      {block.action && (
                        <p className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-relaxed text-stone-500 [overflow-wrap:anywhere]">
                          <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#a8843f]" />
                          <span>{block.action}</span>
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : parsed.intro ? null : (
                <p className="max-w-4xl text-[15px] leading-7 text-stone-800 [overflow-wrap:anywhere]">
                  {digest.summary}
                </p>
              )}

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
          ) : error ? null : (
            <div className="flex items-start gap-3 text-sm text-stone-600">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#881337]" />
              <p>
                Run <strong>Check now</strong> to scrape your competitors’ sale and new-arrival pages
                and generate a plain-English digest under 150 words.
              </p>
            </div>
          )}
        </AnimatePresence>

        <div className="mt-4 md:hidden">
          <button
            type="button"
            onClick={onRefreshDigest}
            disabled={isRefreshing || !hasSnapshots}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-stone-200 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 transition-colors hover:border-[#881337]/30 hover:text-[#881337] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>
              {isRefreshing ? 'Writing digest…' : error ? 'Retry digest' : 'Refresh digest'}
            </span>
          </button>
        </div>
      </div>
    </motion.section>
  );
}
