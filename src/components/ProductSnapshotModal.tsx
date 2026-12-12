import { useEffect } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { CheckSnapshot, Competitor, PkrDisplayOptions } from '../types';
import { formatShortDate, safeHttpsUrl } from '../utils/format';
import { brandAvatarClasses, brandCover, brandMonogram } from '../utils/imagery';
import { ProductsTable } from './ProductsTable';

interface ProductSnapshotModalProps {
  competitor: Competitor | null;
  snapshot: CheckSnapshot | undefined;
  pkrDisplay?: PkrDisplayOptions;
  onClose: () => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

export function ProductSnapshotModal({
  competitor,
  snapshot,
  pkrDisplay,
  onClose,
}: ProductSnapshotModalProps) {
  useEffect(() => {
    if (!competitor) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [competitor, onClose]);

  return (
    <AnimatePresence>
      {competitor && snapshot && (
        <motion.div
          key="snapshot-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="snapshot-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/45 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-lift"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative h-24 shrink-0 overflow-hidden">
              <img
                src={brandCover(competitor.name, 960, 260)}
                alt=""
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-stone-950/85 via-stone-950/40 to-stone-950/10" />

              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-bold shadow-sm ring-1 ring-white/40 ${brandAvatarClasses(
                      competitor.name
                    )}`}
                  >
                    {brandMonogram(competitor.name)}
                  </span>
                  <div className="min-w-0">
                    <h3
                      id="snapshot-modal-title"
                      className="truncate font-display text-lg font-bold text-white sm:text-xl"
                    >
                      {competitor.name}
                    </h3>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-white/75">
                      <span>Captured {formatShortDate(snapshot.capturedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{snapshot.products.length} products</span>
                      {safeHttpsUrl(competitor.url) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <a
                            href={safeHttpsUrl(competitor.url)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 hover:text-white"
                          >
                            <span>Sale page</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close products snapshot"
                  className="shrink-0 rounded-lg bg-white/15 p-2 text-white backdrop-blur transition-colors hover:bg-white/25 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto">
              <ProductsTable
                products={snapshot.products}
                competitorUrl={competitor.url}
                pkrDisplay={pkrDisplay}
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
