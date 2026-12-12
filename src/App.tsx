import { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, RotateCcw, Store } from 'lucide-react';
import { ChangeTimeline } from './components/ChangeTimeline';
import { CompetitorCard } from './components/CompetitorCard';
import { DigestPanel } from './components/DigestPanel';
import { Header, type NavTab } from './components/Header';
import { MenuSnapshotModal } from './components/MenuSnapshotModal';
import { SetupView } from './components/SetupView';
import type { CheckNowResponse, CheckSnapshot, Competitor, WorkspaceState } from './types';

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [isRefreshingDigest, setIsRefreshingDigest] = useState(false);
  const [inspectingCompetitor, setInspectingCompetitor] = useState<Competitor | null>(null);
  const [bannerMessage, setBannerMessage] = useState<{
    type: 'info' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    fetchWorkspace();
  }, []);

  async function fetchWorkspace() {
    setLoadingInitial(true);
    try {
      const res = await fetch('/api/workspace');
      if (!res.ok) throw new Error('Could not load workspace.');
      const data = (await res.json()) as WorkspaceState;
      setWorkspace(data);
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
        text: 'Demo dataset restored with 5 days of seeded history for 3 competitors.',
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
  ) {
    const res = await fetch('/api/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, competitors: competitorsInput }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to save setup.');
    }
    setWorkspace(data as WorkspaceState);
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
        throw new Error(data.error || 'Menu check failed.');
      }

      setWorkspace(data.workspace);

      const failedCount = data.results.filter((r) => !r.ok).length;
      const totalChanges = data.results.reduce((sum, r) => sum + r.changesDetected, 0);

      if (data.digestError) {
        setBannerMessage({
          type: 'error',
          text: `Menus updated, but digest failed: ${data.digestError}`,
        });
      } else if (failedCount > 0) {
        setBannerMessage({
          type: 'error',
          text: `Checked ${data.results.length} competitor(s): ${failedCount} failed (see card details).`,
        });
      } else {
        setBannerMessage({
          type: 'info',
          text: workspace.isDemo
            ? 'Demo check complete — displaying 5-day seeded comparison and digest.'
            : `Checked ${data.results.length} competitor(s) and detected ${totalChanges} menu change(s).`,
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

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7F4] text-stone-900">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onCheckNow={() => handleCheckNow()}
        isChecking={isChecking}
        canCheckNow={Boolean(workspace && workspace.competitors.length > 0)}
      />

      {/* Workspace Context & Demo Mode Bar */}
      <div className="border-b border-stone-200 bg-white/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
            {workspace?.profile.name ? (
              <>
                <span className="font-display font-semibold text-stone-900">
                  {workspace.profile.name}
                </span>
                {workspace.profile.city ? (
                  <>
                    <span aria-hidden="true" className="text-stone-400">·</span>
                    <span className="text-stone-600">{workspace.profile.city}</span>
                  </>
                ) : null}
                <span aria-hidden="true" className="text-stone-400">·</span>
                <span className="text-xs text-stone-500 tabular-nums">
                  {workspace.competitors.length} tracked rivals
                </span>
              </>
            ) : (
              <span className="text-stone-600 text-sm">
                No restaurant configured yet — set up your competitors or explore Demo Mode.
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {workspace?.isDemo && (
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1 text-xs font-medium text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset demo</span>
              </button>
            )}

            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <span className="text-xs font-semibold text-stone-700">
                Demo Mode
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(workspace?.isDemo)}
                onClick={() => handleToggleDemoMode(!workspace?.isDemo)}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E85D04] ${
                  workspace?.isDemo ? 'bg-[#E85D04]' : 'bg-stone-300'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    workspace?.isDemo ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </label>
          </div>
        </div>
      </div>

      {/* Clear Demo Mode Label Banner */}
      {workspace?.isDemo && (
        <div className="bg-amber-50 border-b border-amber-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <p className="font-medium">
              <strong className="font-bold tracking-wide">DEMO DATA</strong> — Showing 5 days of seeded sample history for 3 fictional Lahore restaurants. Live mode never mixes with demo data.
            </p>
            <button
              type="button"
              onClick={() => handleToggleDemoMode(false)}
              className="font-semibold underline hover:text-amber-950 cursor-pointer"
            >
              Exit Demo Mode
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        {bannerMessage && (
          <div
            role={bannerMessage.type === 'error' ? 'alert' : 'status'}
            className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between gap-3 ${
              bannerMessage.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-white border-stone-200 text-stone-800'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {bannerMessage.type === 'error' && (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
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
          </div>
        )}

        {loadingInitial || !workspace ? (
          <div className="space-y-6">
            <div className="h-36 bg-white border border-stone-200 rounded-xl animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="h-44 bg-white border border-stone-200 rounded-xl animate-pulse" />
              <div className="h-44 bg-white border border-stone-200 rounded-xl animate-pulse" />
              <div className="h-44 bg-white border border-stone-200 rounded-xl animate-pulse" />
            </div>
          </div>
        ) : activeTab === 'setup' ? (
          <SetupView
            profile={workspace.profile}
            competitors={workspace.competitors}
            isDemo={workspace.isDemo}
            onSaveSetup={handleSaveSetup}
            onAfterSaveNavigate={() => setActiveTab('dashboard')}
          />
        ) : activeTab === 'timeline' ? (
          <ChangeTimeline
            changes={workspace.changes}
            competitors={workspace.competitors}
          />
        ) : workspace.competitors.length === 0 ? (
          <section className="bg-white border border-stone-200 rounded-xl p-8 sm:p-12 text-center max-w-2xl mx-auto">
            <div className="w-12 h-12 rounded-xl bg-orange-50 border border-orange-200/70 flex items-center justify-center mx-auto text-[#E85D04]">
              <Store className="w-6 h-6" />
            </div>
            <h1 className="font-display text-2xl font-bold text-stone-900 mt-5 text-balance">
              Watch competitor menus and Rs. price moves without checking manually
            </h1>
            <p className="text-sm text-stone-600 mt-2.5 max-w-lg mx-auto leading-relaxed">
              Add your restaurant and 3–5 local rivals to scrape their menus, detect price drops or new combos, and get a plain-English daily action digest.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('setup')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#E85D04] hover:bg-[#D14F00] rounded-lg transition-colors cursor-pointer"
              >
                <span>Set up your restaurant</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleToggleDemoMode(true)}
                className="px-5 py-2.5 text-sm font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors cursor-pointer"
              >
                Load 5-day Demo Mode
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Latest Digest at Top */}
            <DigestPanel
              digest={workspace.digest}
              restaurantName={workspace.profile.name}
              city={workspace.profile.city}
              onRefreshDigest={handleRefreshDigest}
              isRefreshing={isRefreshingDigest}
              hasChanges={workspace.snapshots.length > 0}
            />

            {/* Competitor Cards Grid */}
            <section aria-labelledby="competitors-heading" className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h2
                  id="competitors-heading"
                  className="font-display text-lg font-semibold text-stone-900"
                >
                  Tracked Competitors
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('setup')}
                  className="text-xs font-semibold text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
                >
                  Edit competitors →
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {workspace.competitors.map((comp) => (
                  <CompetitorCard
                    key={comp.id}
                    competitor={comp}
                    latestSnapshot={getLatestSnapshotFor(comp.id)}
                    onInspectMenu={setInspectingCompetitor}
                    onCheckSingle={(id) => handleCheckNow(id)}
                    isChecking={isChecking}
                  />
                ))}
              </div>
            </section>

            {/* Price-Change Timeline Preview */}
            <ChangeTimeline
              changes={workspace.changes}
              competitors={workspace.competitors}
              compact
              onViewAll={() => setActiveTab('timeline')}
            />
          </>
        )}
      </main>

      <MenuSnapshotModal
        competitor={inspectingCompetitor}
        snapshot={inspectingSnapshot}
        onClose={() => setInspectingCompetitor(null)}
      />
    </div>
  );
}
