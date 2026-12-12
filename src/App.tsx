import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AuroraBackground } from './components/AuroraBackground';
import { ChangeTimeline } from './components/ChangeTimeline';
import { CompetitorCard } from './components/CompetitorCard';
import { DashboardHero } from './components/DashboardHero';
import { DigestPanel } from './components/DigestPanel';
import { DiscountSummary } from './components/DiscountSummary';
import { Header, type NavTab } from './components/Header';
import { ProductSnapshotModal } from './components/ProductSnapshotModal';
import { SetupView } from './components/SetupView';
import { EASE } from './components/motion';
import { heroImage } from './utils/imagery';
import type { CheckNowResponse, CheckSnapshot, Competitor, WorkspaceState } from './types';

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('setup');
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [isRefreshingDigest, setIsRefreshingDigest] = useState(false);
  const [inspectingCompetitor, setInspectingCompetitor] = useState<Competitor | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<{
    type: 'info' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    fetchWorkspace();
  }, []);

  useEffect(() => {
    if (!autoRefresh) return;
    const intervalId = window.setInterval(async () => {
      try {
        const res = await fetch('/api/workspace');
        if (!res.ok) return;
        const data = (await res.json()) as WorkspaceState;
        setWorkspace(data);
      } catch {
        /* silent background sync */
      }
    }, 45_000);
    return () => window.clearInterval(intervalId);
  }, [autoRefresh]);

  async function fetchWorkspace() {
    setLoadingInitial(true);
    try {
      const res = await fetch('/api/workspace');
      if (!res.ok) throw new Error('Could not load workspace.');
      const data = (await res.json()) as WorkspaceState;
      setWorkspace(data);
      // Land on Dashboard if snapshots or Demo Mode exist; otherwise start cleanly on Setup (Step 1)
      if (data.isDemo || data.snapshots.length > 0) {
        setActiveTab('dashboard');
      } else {
        setActiveTab('setup');
      }
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load workspace.',
      });
    } finally {
      setLoadingInitial(false);
    }
  }

  async function handleToggleDemoMode(enabled: boolean) {
    setBannerMessage(null);
    try {
      const res = await fetch('/api/demo-mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      if (!res.ok) throw new Error('Could not switch mode.');
      const data = (await res.json()) as WorkspaceState;
      setWorkspace(data);
      setInspectingCompetitor(null);
      if (enabled) {
        setActiveTab('dashboard');
      } else if (data.snapshots.length === 0) {
        setActiveTab('setup');
      }
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not toggle Demo Mode.',
      });
    }
  }

  async function handleResetDemo() {
    setBannerMessage(null);
    try {
      const res = await fetch('/api/demo-mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: true, reset: true }),
      });
      if (!res.ok) throw new Error('Could not reset demo dataset.');
      const data = (await res.json()) as WorkspaceState;
      setWorkspace(data);
      setBannerMessage({
        type: 'info',
        text: 'DEMO DATA restored with 5 days of history for 3 fictional Lahore fashion brands.',
      });
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not reset demo data.',
      });
    }
  }

  async function handleSaveSetup(
    profile: WorkspaceState['profile'],
    competitorsInput: Array<{ id?: string; name: string; url: string }>
  ): Promise<WorkspaceState> {
    const res = await fetch('/api/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, competitors: competitorsInput }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to save setup.');
    }
    const saved = data as WorkspaceState;
    setWorkspace(saved);
    return saved;
  }

  async function handleCheckSingleAfterSave(
    profile: WorkspaceState['profile'],
    competitorsInput: Array<{ id?: string; name: string; url: string }>,
    competitorIndex: number
  ) {
    const saved = await handleSaveSetup(profile, competitorsInput);
    const target = saved.competitors[competitorIndex];
    if (!target) {
      throw new Error('Could not locate competitor to check.');
    }
    await handleCheckNow(target.id);
  }

  async function handleCheckNow(competitorId?: string) {
    if (!workspace || workspace.competitors.length === 0) {
      setActiveTab('setup');
      return;
    }

    setIsChecking(true);
    setBannerMessage(null);
    try {
      const res = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(competitorId ? { competitorId } : {}),
      });
      const data = (await res.json()) as CheckNowResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Check failed.');
      }

      setWorkspace(data.workspace);

      const failedCount = data.results.filter((r) => !r.ok).length;
      const totalProducts = data.results.reduce((sum, r) => sum + r.productsExtracted, 0);
      const totalChanges = data.results.reduce((sum, r) => sum + r.changesDetected, 0);

      if (data.digestError) {
        setBannerMessage({
          type: 'error',
          text: `Extracted ${totalProducts} product(s), but digest failed: ${data.digestError}`,
        });
      } else if (failedCount > 0) {
        setBannerMessage({
          type: 'error',
          text: `Checked ${data.results.length} brand(s): ${failedCount} failed (see card details).`,
        });
      } else {
        setBannerMessage({
          type: 'info',
          text: data.workspace.isDemo
            ? 'DEMO DATA check complete — displaying 5-day price war, new arrivals, and digest.'
            : `Checked ${data.results.length} brand(s): ${totalProducts} product(s) extracted, ${totalChanges} change(s) detected.`,
        });
      }
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to run check.',
      });
    } finally {
      setIsChecking(false);
    }
  }

  async function handleRefreshDigest() {
    setIsRefreshingDigest(true);
    setBannerMessage(null);
    try {
      const res = await fetch('/api/digest', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not refresh digest.');
      }
      setWorkspace(data.workspace as WorkspaceState);
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to refresh digest.',
      });
    } finally {
      setIsRefreshingDigest(false);
    }
  }

  function getLatestSnapshotFor(competitorId: string): CheckSnapshot | undefined {
    if (!workspace) return undefined;
    return workspace.snapshots
      .filter((s) => s.competitorId === competitorId)
      .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))[0];
  }

  const inspectingSnapshot = inspectingCompetitor
    ? getLatestSnapshotFor(inspectingCompetitor.id)
    : undefined;

  const hasCompetitors = Boolean(workspace && workspace.competitors.length > 0);

  return (
    <div className="flex min-h-screen flex-col text-stone-900">
      <AuroraBackground />

      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onCheckNow={() => handleCheckNow()}
        isChecking={isChecking}
        canCheckNow={hasCompetitors}
        autoRefresh={autoRefresh}
        onToggleAutoRefresh={() => setAutoRefresh((prev) => !prev)}
      />

      {/* Brand Context & Demo Mode Bar */}
      <div className="border-b border-stone-200/70 glass">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
            {workspace?.profile.name ? (
              <>
                {workspace.isDemo && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    Demo
                  </span>
                )}
                <span className="font-display font-bold text-stone-900">
                  {workspace.profile.name}
                </span>
                <span aria-hidden="true" className="text-stone-400">·</span>
                <span className="text-xs text-stone-500 tabular-nums">
                  {workspace.competitors.length} tracked competitors
                </span>
              </>
            ) : (
              <span className="flex items-center gap-2 text-sm text-stone-600">
                <TrendingUp className="h-4 w-4 text-[#a8843f]" />
                No fashion brand configured yet — add your watchlist or explore Demo Mode.
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {workspace?.isDemo && (
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1 text-xs font-medium text-stone-600 transition-colors hover:text-stone-900 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset demo</span>
              </button>
            )}

            <label className="inline-flex cursor-pointer select-none items-center gap-2.5">
              <span className="text-xs font-semibold text-stone-700">Demo Mode</span>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(workspace?.isDemo)}
                onClick={() => handleToggleDemoMode(!workspace?.isDemo)}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#881337] ${
                  workspace?.isDemo ? 'bg-[#881337]' : 'bg-stone-300'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                    workspace?.isDemo ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </label>
          </div>
        </div>
      </div>

      {/* Clear DEMO DATA Banner */}
      <AnimatePresence>
        {workspace?.isDemo && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-amber-200 bg-amber-50"
          >
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs text-amber-900 sm:px-6">
              <p className="font-medium">
                <strong className="font-bold tracking-wide">DEMO DATA</strong> — 5 days of seeded
                history for 3 fictional Lahore fashion brands (price war, new arrivals, and removed
                items). Live mode stays completely separate.
              </p>
              <button
                type="button"
                onClick={() => handleToggleDemoMode(false)}
                className="font-semibold underline hover:text-amber-950 cursor-pointer"
              >
                Exit Demo Mode
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <AnimatePresence mode="wait">
          {bannerMessage && (
            <motion.div
              key={bannerMessage.text}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              role={bannerMessage.type === 'error' ? 'alert' : 'status'}
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-soft ${
                bannerMessage.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : 'border-stone-200 bg-white/85 text-stone-800 backdrop-blur'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {bannerMessage.type === 'error' ? (
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                ) : (
                  <Sparkles className="h-4 w-4 shrink-0 text-[#a8843f]" />
                )}
                <span>{bannerMessage.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setBannerMessage(null)}
                className="text-xs font-medium text-stone-500 hover:text-stone-900 cursor-pointer"
              >
                Dismiss
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {loadingInitial || !workspace ? (
          <div className="space-y-6">
            <div className="shimmer h-56 rounded-[1.75rem] border border-stone-200/80" />
            <div className="shimmer h-40 rounded-2xl border border-stone-200/80" />
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <div className="shimmer h-64 rounded-2xl border border-stone-200/80" />
              <div className="shimmer h-64 rounded-2xl border border-stone-200/80" />
              <div className="shimmer h-64 rounded-2xl border border-stone-200/80" />
            </div>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.32, ease: EASE }}
            >
              {activeTab === 'setup' ? (
                <SetupView
                  profile={workspace.profile}
                  competitors={workspace.competitors}
                  snapshots={workspace.snapshots}
                  isDemo={workspace.isDemo}
                  isChecking={isChecking}
                  onSaveSetup={async (p, c) => {
                    await handleSaveSetup(p, c);
                  }}
                  onCheckSingleAfterSave={handleCheckSingleAfterSave}
                  onAfterSaveNavigate={() => setActiveTab('dashboard')}
                />
              ) : activeTab === 'timeline' ? (
                <ChangeTimeline changes={workspace.changes} competitors={workspace.competitors} />
              ) : workspace.competitors.length === 0 ? (
                <section className="mx-auto max-w-3xl overflow-hidden rounded-[1.75rem] border border-stone-200/90 bg-white shadow-soft">
                  <div className="relative h-44 overflow-hidden">
                    <img
                      src={heroImage(1, 900, 360)}
                      alt="Fashion collection editorial"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-stone-950/30 to-transparent" />
                    <div className="absolute bottom-4 left-6 flex items-center gap-2 text-white">
                      <ShoppingBag className="h-5 w-5" />
                      <span className="text-xs font-semibold uppercase tracking-[0.2em]">
                        Start watching
                      </span>
                    </div>
                  </div>
                  <div className="p-8 text-center sm:p-12">
                    <h1 className="font-display text-2xl font-bold text-stone-900 text-balance sm:text-3xl">
                      Track competitor sales, markdowns, and new arrivals automatically
                    </h1>
                    <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-stone-600">
                      Add your fashion brand and 2–4 competitor sale or new-arrival pages (like
                      Khaadi, Bareeze, or Sapphire) to detect price drops, % OFF changes, and get an
                      actionable digest.
                    </p>
                    <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                      <motion.button
                        type="button"
                        onClick={() => setActiveTab('setup')}
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-br from-[#881337] to-[#6d0e2b] px-5 py-2.5 text-sm font-semibold text-white shadow-glow cursor-pointer"
                      >
                        <span>Set up your watchlist</span>
                        <ArrowRight className="h-4 w-4" />
                      </motion.button>
                      <button
                        type="button"
                        onClick={() => handleToggleDemoMode(true)}
                        className="rounded-xl bg-stone-100 px-5 py-2.5 text-sm font-semibold text-stone-700 transition-colors hover:bg-stone-200 cursor-pointer"
                      >
                        Load 5-day Demo Mode
                      </button>
                    </div>
                  </div>
                </section>
              ) : (
                <div className="space-y-6">
                  <DashboardHero
                    workspace={workspace}
                    onCheckNow={() => handleCheckNow()}
                    onEditWatchlist={() => setActiveTab('setup')}
                    isChecking={isChecking}
                  />

                  <DigestPanel
                    digest={workspace.digest}
                    brandName={workspace.profile.name}
                    onRefreshDigest={handleRefreshDigest}
                    isRefreshing={isRefreshingDigest}
                    hasSnapshots={workspace.snapshots.length > 0}
                  />

                  <DiscountSummary
                    competitors={workspace.competitors}
                    snapshots={workspace.snapshots}
                  />

                  <section aria-labelledby="competitors-heading" className="space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <h2
                        id="competitors-heading"
                        className="font-display text-xl font-bold text-stone-900"
                      >
                        Tracked Fashion Brands
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('setup')}
                        className="text-xs font-semibold text-stone-600 transition-colors hover:text-[#881337] cursor-pointer"
                      >
                        Edit watchlist →
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                      {workspace.competitors.map((comp, idx) => (
                        <motion.div
                          key={comp.id}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.5, ease: EASE, delay: idx * 0.07 }}
                        >
                          <CompetitorCard
                            competitor={comp}
                            latestSnapshot={getLatestSnapshotFor(comp.id)}
                            onInspectProducts={setInspectingCompetitor}
                            onCheckSingle={(id) => handleCheckNow(id)}
                            isChecking={isChecking}
                          />
                        </motion.div>
                      ))}
                    </div>
                  </section>

                  <ChangeTimeline
                    changes={workspace.changes}
                    competitors={workspace.competitors}
                    compact
                    onViewAll={() => setActiveTab('timeline')}
                  />
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      <footer className="mt-auto border-t border-stone-200/70 bg-white/50 py-5 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-1 px-4 text-xs text-stone-500 sm:flex-row sm:px-6">
          <span className="font-display text-sm font-semibold text-stone-700">
            Rival<span className="text-[#881337]">Watch</span>
          </span>
          <span>Competitive fashion intelligence, distilled into plain English.</span>
        </div>
        <p className="mx-auto mt-2 max-w-6xl px-4 text-center text-[11px] leading-relaxed text-stone-400 sm:px-6">
          RivalWatch tracks publicly available pages. Not affiliated with any brand shown. Brand
          names belong to their owners.
        </p>
      </footer>

      <ProductSnapshotModal
        competitor={inspectingCompetitor}
        snapshot={inspectingSnapshot}
        onClose={() => setInspectingCompetitor(null)}
      />
    </div>
  );
}
