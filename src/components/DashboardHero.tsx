import { ArrowDownRight, ArrowUpRight, RefreshCw, Sparkles, Tag, TrendingDown } from 'lucide-react';
import { motion } from 'motion/react';
import type { CheckSnapshot, Competitor, PriceChange, WorkspaceState } from '../types';
import { getDisplayUrl, safeHttpsUrl } from '../utils/format';
import { brandCover } from '../utils/imagery';
import { AnimatedNumber, EASE } from './motion';

interface DashboardHeroProps {
  workspace: WorkspaceState;
  onCheckNow: () => void;
  onEditWatchlist: () => void;
  isChecking: boolean;
}

interface HeroCard {
  key: string;
  image: string;
  href: string | null;
  alt: string;
  brandName: string | null;
  productName: string | null;
  rotate: number;
  illustrative: boolean;
}

const CARD_ROTATIONS = [-5, 3, -2] as const;

function latestSnapshotFor(snapshots: CheckSnapshot[], competitorId: string) {
  return snapshots
    .filter((s) => s.competitorId === competitorId)
    .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))[0];
}

function changeLabel(change: PriceChange): string {
  switch (change.type) {
    case 'price_drop':
      return `${change.product} dropped in price`;
    case 'price_rise':
      return `${change.product} price rose`;
    case 'new_arrival':
      return `New arrival: ${change.product}`;
    case 'removed_product':
      return `${change.product} was removed`;
    case 'new_discount':
      return `${change.product} now on sale`;
    case 'discount_change':
      return `${change.product} discount shifted`;
    default:
      return change.product;
  }
}

function buildLiveCards(competitors: Competitor[], snapshots: CheckSnapshot[]): HeroCard[] {
  const cards: HeroCard[] = [];

  for (const comp of competitors) {
    const latest = latestSnapshotFor(snapshots, comp.id);
    if (!latest) continue;

    for (const product of latest.products) {
      const safeImage = safeHttpsUrl(product.imageUrl);
      if (!safeImage) continue;

      cards.push({
        key: `${comp.id}:${product.productUrl ?? product.name}:${cards.length}`,
        image: safeImage,
        href: getDisplayUrl(comp.url, product.productUrl),
        alt: `${comp.name} — ${product.name}`,
        brandName: comp.name,
        productName: product.name,
        rotate: CARD_ROTATIONS[cards.length % CARD_ROTATIONS.length],
        illustrative: false,
      });

      if (cards.length === 3) return cards;
    }
  }

  return cards;
}

function buildIllustrativeCards(competitors: Competitor[]): HeroCard[] {
  return competitors.slice(0, 3).map((comp, idx) => ({
    key: `illustrative-${comp.id}`,
    image: brandCover(comp.name, 460, 560),
    href: null,
    alt: 'Illustrative fashion image',
    brandName: null,
    productName: null,
    rotate: CARD_ROTATIONS[idx],
    illustrative: true,
  }));
}

function cardPosition(index: number): string {
  if (index === 0) return 'left-0 top-6 z-10';
  if (index === 1) return 'left-1/2 top-0 z-20 -translate-x-1/2';
  return 'right-0 top-12 z-0';
}

export function DashboardHero({
  workspace,
  onCheckNow,
  onEditWatchlist,
  isChecking,
}: DashboardHeroProps) {
  const { competitors, snapshots, changes, profile } = workspace;
  const highConfidenceChanges = changes.filter((change) => !change.lowConfidence);
  const digestReportedNoChanges = workspace.digest?.changeCount === 0;

  let totalProducts = 0;
  let maxDiscount = 0;
  let discountedProducts = 0;

  for (const comp of competitors) {
    const latest = latestSnapshotFor(snapshots, comp.id);
    if (!latest) continue;
    totalProducts += latest.products.length;
    for (const product of latest.products) {
      const discount =
        product.discountPercent && product.discountPercent > 0
          ? product.discountPercent
          : product.originalPrice && product.currentPrice && product.originalPrice > product.currentPrice
            ? Math.round(
                ((product.originalPrice - product.currentPrice) / product.originalPrice) * 100
              )
            : 0;
      if (discount > 0) {
        discountedProducts += 1;
        maxDiscount = Math.max(maxDiscount, discount);
      }
    }
  }

  const stats = [
    { label: 'Competitors', value: competitors.length, suffix: '' },
    { label: 'Products tracked', value: totalProducts, suffix: '' },
    { label: 'Changes logged', value: highConfidenceChanges.length, suffix: '' },
    { label: 'Peak markdown', value: maxDiscount, suffix: '%' },
  ];

  const liveCards = buildLiveCards(competitors, snapshots);
  const illustrative = liveCards.length === 0;
  const cards = illustrative ? buildIllustrativeCards(competitors) : liveCards;

  const tickerItems = digestReportedNoChanges ? [] : highConfidenceChanges.slice(0, 8);

  return (
    <div className="space-y-5">
      <motion.section
        initial={{ opacity: 0, y: 22 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: EASE }}
        className="relative overflow-hidden rounded-[1.75rem] border border-stone-200/80 bg-gradient-to-br from-white via-[#fdfbf8] to-[#f6efe9] p-6 shadow-soft sm:p-9"
      >
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#881337]/10 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-[#c6a15b]/15 blur-3xl" />

        <div className="relative grid items-center gap-8 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#881337]/15 bg-[#881337]/[0.06] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#881337]">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#881337] opacity-70" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#881337]" />
              </span>
              Fashion Intelligence · Live
            </span>

            <h1 className="mt-4 font-display text-3xl font-bold leading-[1.08] tracking-tight text-stone-900 text-balance sm:text-[2.6rem]">
              Stay ahead of every
              <span className="text-gradient"> markdown</span> and
              <span className="text-gradient"> arrival</span>.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-stone-600">
              {profile.name ? (
                <>
                  <span className="font-semibold text-stone-800">{profile.name}</span> is tracking{' '}
                  {competitors.length} competitor{competitors.length === 1 ? '' : 's'} — price drops,
                  discount shifts, new arrivals, and removals, distilled into one actionable digest.
                </>
              ) : (
                'Track competitor price drops, discount shifts, and new arrivals in one actionable digest.'
              )}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {stats.map((stat, idx) => (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 + idx * 0.08, duration: 0.5, ease: EASE }}
                  className="rounded-xl border border-white/70 bg-white/70 px-3.5 py-3 shadow-[0_1px_0_rgba(255,255,255,0.8)_inset] backdrop-blur"
                >
                  <div className="font-mono text-2xl font-bold tabular-nums text-stone-900">
                    <AnimatedNumber value={stat.value} suffix={stat.suffix} duration={1.4} />
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-stone-500">
                    {stat.label}
                  </div>
                </motion.div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <motion.button
                type="button"
                onClick={onCheckNow}
                disabled={isChecking}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-br from-[#881337] to-[#6d0e2b] px-5 py-2.5 text-sm font-semibold text-white shadow-glow disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${isChecking ? 'animate-spin' : ''}`} />
                {isChecking ? 'Checking competitors…' : 'Run a fresh check'}
              </motion.button>
              <button
                type="button"
                onClick={onEditWatchlist}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white/70 px-4 py-2.5 text-sm font-semibold text-stone-700 transition-colors hover:border-stone-300 hover:text-stone-900 cursor-pointer"
              >
                Edit watchlist
                <ArrowUpRight className="h-4 w-4" />
              </button>
              <span className="inline-flex items-center gap-1.5 text-xs text-stone-500">
                <Tag className="h-3.5 w-3.5 text-[#a8843f]" />
                {discountedProducts} product{discountedProducts === 1 ? '' : 's'} currently discounted
              </span>
            </div>
          </div>

          <div className="relative hidden h-72 lg:block">
            {cards.map((card, idx) => {
              const className = `absolute w-40 overflow-hidden rounded-2xl border-4 border-white shadow-lift ${cardPosition(idx)}`;

              const inner = (
                <>
                  <img
                    src={card.image}
                    alt={card.alt}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-52 w-full object-cover"
                  />
                  {!card.illustrative && card.brandName && card.productName && (
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-stone-950/85 via-stone-950/40 to-transparent p-2.5">
                      <p className="truncate text-[9px] font-semibold uppercase tracking-[0.14em] text-white/70">
                        {card.brandName}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-[11px] font-semibold text-white">
                        {card.productName}
                      </p>
                    </div>
                  )}
                </>
              );

              if (card.href) {
                return (
                  <motion.a
                    key={card.key}
                    href={card.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    initial={{ opacity: 0, y: 30, rotate: card.rotate * 2 }}
                    animate={{ opacity: 1, y: 0, rotate: card.rotate }}
                    transition={{ delay: 0.2 + idx * 0.12, duration: 0.7, ease: EASE }}
                    whileHover={{ y: -8, rotate: 0, zIndex: 20 }}
                    className={className}
                  >
                    {inner}
                  </motion.a>
                );
              }

              return (
                <motion.div
                  key={card.key}
                  initial={{ opacity: 0, y: 30, rotate: card.rotate * 2 }}
                  animate={{ opacity: 1, y: 0, rotate: card.rotate }}
                  transition={{ delay: 0.2 + idx * 0.12, duration: 0.7, ease: EASE }}
                  whileHover={{ y: -8, rotate: 0, zIndex: 20 }}
                  className={className}
                >
                  {inner}
                </motion.div>
              );
            })}

            {illustrative && (
              <span className="pointer-events-none absolute inset-x-0 bottom-0 z-30 mx-auto w-fit rounded-full border border-white/70 bg-white/85 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500 shadow-sm backdrop-blur">
                Illustrative images
              </span>
            )}
          </div>
        </div>
      </motion.section>

      {tickerItems.length > 0 && (
        <div className="marquee-mask relative overflow-hidden rounded-xl border border-stone-200/80 bg-white/60 py-2.5">
          <div className="flex w-max animate-[marquee_38s_linear_infinite] items-center gap-8">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center gap-8" aria-hidden={dup === 1}>
                {tickerItems.map((change) => (
                  <span
                    key={`${dup}-${change.id}`}
                    className="flex items-center gap-2 whitespace-nowrap text-xs text-stone-600"
                  >
                    {change.type === 'price_rise' ? (
                      <ArrowUpRight className="h-3.5 w-3.5 text-red-500" />
                    ) : change.type === 'price_drop' || change.type === 'new_discount' ? (
                      <ArrowDownRight className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5 text-[#a8843f]" />
                    )}
                    <span className="font-medium text-stone-800">{changeLabel(change)}</span>
                    <span className="text-stone-400">·</span>
                    <span className="text-stone-500">{change.competitor}</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
          <span className="pointer-events-none absolute left-3 top-1/2 inline-flex -translate-y-1/2 items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#881337] shadow-sm">
            <Sparkles className="h-3 w-3" /> Live feed
          </span>
        </div>
      )}
    </div>
  );
}
