import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, Lock, RotateCcw, ShoppingBag } from 'lucide-react';
import { ChangeTimeline } from './components/ChangeTimeline';
import { CompetitorCard } from './components/CompetitorCard';
import { DigestPanel } from './components/DigestPanel';
import { DiscountSummary } from './components/DiscountSummary';
import { Header, type NavTab } from './components/Header';
import { ProductSnapshotModal } from './components/ProductSnapshotModal';
import { SetupView } from './components/SetupView';
import type {
  CheckNowResponse,
  CheckSnapshot,
  Competitor,
  CompetitorCheckState,
  ExchangeRateInputs,
  PkrDisplayOptions,
  SourceTestResult,
  WorkspaceState,
} from './types';
import { PKR_ESTIMATE_FOOTNOTE, parseExchangeRate } from './utils/format';

const EXCHANGE_RATES_STORAGE_KEY = 'rivalwatch_exchange_rates';

function loadStoredExchangeRates(): ExchangeRateInputs {
  try {
    const raw = window.localStorage.getItem(EXCHANGE_RATES_STORAGE_KEY);
    if (!raw) return { USD: '', GBP: '' };
    const parsed = JSON.parse(raw) as Partial<ExchangeRateInputs>;
    const usd =
      typeof parsed?.USD === 'string' && parseExchangeRate(parsed.USD) !== null
        ? parsed.USD.trim()
        : '';
    const gbp =
      typeof parsed?.GBP === 'string' && parseExchangeRate(parsed.GBP) !== null
        ? parsed.GBP.trim()
        : '';
    return { USD: usd, GBP: gbp };
  } catch {
    return { USD: '', GBP: '' };
  }
}

function formatAutomaticCheckTime(iso: string | null | undefined): string {
  if (!iso) return 'not yet';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'not yet';
  return date.toLocaleString();
}

type PendingLiveAction =
  | { type: 'scrape'; competitorId?: string }
  | { type: 'digest' }
  | { type: 'reset-live' }
  | {
      type: 'test';
      input: { id?: string; name: string; url: string };
      resolve: (value: SourceTestResult | null) => void;
      reject: (err: Error) => void;
    }
  | {
      type: 'unlock';
      resolve: (passcode: string) => void;
      reject: (err: Error) => void;
    };

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('setup');
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [isRefreshingDigest, setIsRefreshingDigest] = useState(false);
  const [digestError, setDigestError] = useState<string | null>(null);
  const [checkStates, setCheckStates] = useState<Record<string, CompetitorCheckState>>({});
  const [checkProgress, setCheckProgress] = useState({ completed: 0, total: 0 });
  const [checkStartedAt, setCheckStartedAt] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [inspectingCompetitor, setInspectingCompetitor] = useState<Competitor | null>(null);
  const [bannerMessage, setBannerMessage] = useState<{
    type: 'info' | 'error';
    text: string;
  } | null>(null);

  // Kept strictly in memory for this browser session
  const adminPasscodeRef = useRef('');
  const [passcodeDraft, setPasscodeDraft] = useState('');
  const [passcodeModalOpen, setPasscodeModalOpen] = useState(false);
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const pendingActionRef = useRef<PendingLiveAction | null>(null);

  // Display-only approximate PKR toggle (default off) and user-entered exchange rates
  const [exchangeRates, setExchangeRates] = useState<ExchangeRateInputs>(() =>
    loadStoredExchangeRates()
  );
  const [showApproxPkr, setShowApproxPkr] = useState(false);

  const usdRate = parseExchangeRate(exchangeRates.USD);
  const gbpRate = parseExchangeRate(exchangeRates.GBP);
  const hasRequiredExchangeRates = usdRate !== null && gbpRate !== null;
  const effectiveShowApproxPkr = showApproxPkr && hasRequiredExchangeRates;
  const pkrDisplay: PkrDisplayOptions = {
    enabled: effectiveShowApproxPkr,
    rates: {
      USD: usdRate,
      GBP: gbpRate,
    },
  };

  function handleChangeExchangeRates(next: ExchangeRateInputs) {
    setExchangeRates(next);
    try {
      window.localStorage.setItem(EXCHANGE_RATES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
    if (parseExchangeRate(next.USD) === null || parseExchangeRate(next.GBP) === null) {
      setShowApproxPkr(false);
    }
  }

  useEffect(() => {
    fetchWorkspace();
  }, []);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      refreshWorkspaceSilently();
    }, 45_000);
    return () => window.clearInterval(timer);
  }, [autoRefresh]);

  useEffect(() => {
    if (checkStartedAt === null) {
      setElapsedSeconds(0);
      return;
    }
    setElapsedSeconds(0);
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - checkStartedAt) / 1000)));
    }, 1_000);
    return () => window.clearInterval(timer);
  }, [checkStartedAt]);

  async function refreshWorkspaceSilently() {
    try {
      const res = await fetch('/api/workspace');
      if (!res.ok) return;
      const data = (await res.json()) as WorkspaceState;
      setWorkspace(data);
    } catch {
      // Ignore background poll failures
    }
  }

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
    competitorsInput: Array<{ id?: string; name: string; url: string }>,
    passcodeOverride?: string
  ): Promise<WorkspaceState> {
    const cleanPayload = {
      profile: { name: profile.name.trim() },
      competitors: competitorsInput.map((item) => ({
        ...(item.id ? { id: item.id } : {}),
        name: item.name.trim(),
        url: item.url.trim(),
      })),
    };

    let activePasscode = passcodeOverride ?? adminPasscodeRef.current;
    if (workspace && !workspace.isDemo && workspace.adminPasscodeRequired && !activePasscode) {
      activePasscode = await new Promise<string>((resolve, reject) => {
        promptForPasscode({ type: 'unlock', resolve, reject });
      });
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (workspace && !workspace.isDemo && activePasscode) {
      headers['X-Admin-Passcode'] = activePasscode;
    }

    const res = await fetch('/api/setup', {
      method: 'POST',
      headers,
      body: JSON.stringify(cleanPayload),
    });
    const data = (await res.json().catch(() => ({}))) as WorkspaceState & {
      error?: string;
      passcodeRequired?: boolean;
    };

    if (res.status === 401 && data.passcodeRequired && workspace && !workspace.isDemo) {
      adminPasscodeRef.current = '';
      const retryPasscode = await new Promise<string>((resolve, reject) => {
        promptForPasscode(
          { type: 'unlock', resolve, reject },
          activePasscode ? 'Incorrect passcode. Please try again.' : undefined
        );
      });
      return handleSaveSetup(profile, competitorsInput, retryPasscode);
    }

    if (!res.ok) {
      throw new Error(data.error || 'Failed to save setup.');
    }

    adminPasscodeRef.current = activePasscode;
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

  async function handleTestSource(
    input: { id?: string; name: string; url: string },
    passcodeOverride?: string
  ): Promise<SourceTestResult | null> {
    const activePasscode = passcodeOverride ?? adminPasscodeRef.current;
    if (workspace && !workspace.isDemo && workspace.adminPasscodeRequired && !activePasscode) {
      return new Promise<SourceTestResult | null>((resolve, reject) => {
        promptForPasscode({ type: 'test', input, resolve, reject });
      });
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (workspace && !workspace.isDemo && activePasscode) {
      headers['X-Admin-Passcode'] = activePasscode;
    }

    const res = await fetch('/api/scrape', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        mode: 'test',
        competitorId: input.id,
        url: input.url,
        name: input.name,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      testResult?: SourceTestResult;
      error?: string;
      passcodeRequired?: boolean;
    };

    if (res.status === 401 && data.passcodeRequired && workspace && !workspace.isDemo) {
      adminPasscodeRef.current = '';
      return new Promise<SourceTestResult | null>((resolve, reject) => {
        promptForPasscode(
          { type: 'test', input, resolve, reject },
          activePasscode ? 'Incorrect passcode. Please try again.' : undefined
        );
      });
    }

    if (!res.ok || !data.testResult) {
      throw new Error(data.error || 'Source test failed.');
    }

    return data.testResult;
  }

  async function handleResetLiveData(passcodeOverride?: string): Promise<boolean> {
    const activePasscode = passcodeOverride ?? adminPasscodeRef.current;
    if (workspace && workspace.adminPasscodeRequired && !activePasscode) {
      promptForPasscode({ type: 'reset-live' });
      return false;
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (activePasscode) {
      headers['X-Admin-Passcode'] = activePasscode;
    }

    const res = await fetch('/api/reset-live', {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });

    const data = (await res.json().catch(() => ({}))) as {
      workspace?: WorkspaceState;
      error?: string;
      passcodeRequired?: boolean;
    };

    if (res.status === 401 && data.passcodeRequired) {
      adminPasscodeRef.current = '';
      promptForPasscode(
        { type: 'reset-live' },
        activePasscode ? 'Incorrect passcode. Please try again.' : undefined
      );
      return false;
    }

    if (!res.ok || !data.workspace) {
      throw new Error(data.error || 'Could not reset live data.');
    }

    setWorkspace(data.workspace);
    setDigestError(null);
    setCheckStates({});
    setBannerMessage({
      type: 'info',
      text: 'Live snapshots and changes cleared. Demo Mode data was not touched.',
    });
    return true;
  }

  function promptForPasscode(action: PendingLiveAction, errorMsg?: string) {
    pendingActionRef.current = action;
    setPasscodeDraft('');
    setPasscodeError(errorMsg ?? null);
    setPasscodeModalOpen(true);
  }

  async function consumeScrapeStream(
    res: Response,
    total: number
  ): Promise<{
    results: CheckNowResponse['results'];
    workspace: WorkspaceState | null;
  }> {
    const reader = res.body?.getReader();
    if (!reader) {
      throw new Error('This browser cannot stream check progress.');
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let results: CheckNowResponse['results'] = [];
    let latestWorkspace: WorkspaceState | null = null;
    let sawDone = false;

    const handleEvent = (event: unknown) => {
      if (!event || typeof event !== 'object') return;
      const payload = event as Record<string, unknown>;

      if (payload.type === 'progress' && typeof payload.competitorId === 'string') {
        const phase = payload.phase === 'extracting' ? 'extracting' : 'scraping';
        setCheckStates((prev) => ({
          ...prev,
          [payload.competitorId as string]: { status: phase },
        }));
        return;
      }

      if (payload.type === 'competitor' && payload.result) {
        const result = payload.result as CheckNowResponse['results'][number];
        results = [
          ...results.filter((item) => item.competitorId !== result.competitorId),
          result,
        ];
        setCheckProgress({ completed: results.length, total });
        setCheckStates((prev) => ({
          ...prev,
          [result.competitorId]: {
            status: result.ok ? 'saved' : 'error',
            message: result.error,
          },
        }));
        if (payload.workspace) {
          latestWorkspace = payload.workspace as WorkspaceState;
          setWorkspace(latestWorkspace);
        }
        return;
      }

      if (payload.type === 'done') {
        sawDone = true;
        if (payload.workspace) {
          latestWorkspace = payload.workspace as WorkspaceState;
          setWorkspace(latestWorkspace);
        }
        if (Array.isArray(payload.results)) {
          results = payload.results as CheckNowResponse['results'];
          setCheckProgress({ completed: results.length, total });
          setCheckStates((prev) => {
            const next = { ...prev };
            for (const result of results) {
              next[result.competitorId] = {
                status: result.ok ? 'saved' : 'error',
                message: result.error,
              };
            }
            return next;
          });
        }
        return;
      }

      if (payload.type === 'error') {
        throw new Error(
          typeof payload.error === 'string' ? payload.error : 'Check failed. Please try again.'
        );
      }
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let newlineIndex = buffer.indexOf('\n');
        while (newlineIndex !== -1) {
          const line = buffer.slice(0, newlineIndex).trim();
          buffer = buffer.slice(newlineIndex + 1);
          if (line) {
            let event: unknown = null;
            try {
              event = JSON.parse(line);
            } catch {
              event = null;
            }
            handleEvent(event);
          }
          newlineIndex = buffer.indexOf('\n');
        }
      }
      buffer += decoder.decode();
    } finally {
      reader.releaseLock();
    }

    if (buffer.trim()) {
      try {
        handleEvent(JSON.parse(buffer));
      } catch {
        // Ignore a trailing partial line.
      }
    }

    if (!sawDone) {
      throw new Error('Check was interrupted. Partial results were kept.');
    }

    return { results, workspace: latestWorkspace };
  }

  async function handleCheckNow(competitorId?: string, passcodeOverride?: string) {
    if (isChecking) return;
    if (!workspace || workspace.competitors.length === 0) {
      setActiveTab('setup');
      return;
    }

    const activePasscode = passcodeOverride ?? adminPasscodeRef.current;
    if (!workspace.isDemo && workspace.adminPasscodeRequired && !activePasscode) {
      promptForPasscode({ type: 'scrape', competitorId });
      return;
    }

    const targets = competitorId
      ? workspace.competitors.filter((comp) => comp.id === competitorId)
      : workspace.competitors;
    if (targets.length === 0) {
      setActiveTab('setup');
      return;
    }

    setIsChecking(true);
    setBannerMessage(null);
    setDigestError(null);
    setCheckStates(
      Object.fromEntries(
        targets.map((comp) => [comp.id, { status: 'queued' as const }])
      )
    );
    setCheckProgress({ completed: 0, total: targets.length });
    setCheckStartedAt(Date.now());
    setElapsedSeconds(0);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/x-ndjson',
      };
      if (!workspace.isDemo && activePasscode) {
        headers['X-Admin-Passcode'] = activePasscode;
      }

      const res = await fetch('/api/scrape', {
        method: 'POST',
        headers,
        body: JSON.stringify(competitorId ? { competitorId } : {}),
      });
      const contentType = res.headers.get('content-type') ?? '';

      if (res.status === 401) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          passcodeRequired?: boolean;
        };
        if (data.passcodeRequired && !workspace.isDemo) {
          adminPasscodeRef.current = '';
          promptForPasscode(
            { type: 'scrape', competitorId },
            activePasscode ? 'Incorrect passcode. Please try again.' : undefined
          );
          return;
        }
        throw new Error(data.error || 'Check failed.');
      }

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'Check failed.');
      }

      let finalWorkspace: WorkspaceState | null = null;
      let results: CheckNowResponse['results'] = [];

      if (contentType.includes('application/x-ndjson') && res.body) {
        const streamed = await consumeScrapeStream(res, targets.length);
        finalWorkspace = streamed.workspace;
        results = streamed.results;
      } else {
        const data = (await res.json()) as CheckNowResponse & { error?: string };
        finalWorkspace = data.workspace;
        results = data.results ?? [];
        setWorkspace(data.workspace);
        setCheckProgress({ completed: results.length, total: targets.length });
        setCheckStates((prev) => {
          const next = { ...prev };
          for (const result of results) {
            next[result.competitorId] = {
              status: result.ok ? 'saved' : 'error',
              message: result.error,
            };
          }
          return next;
        });
        if (data.digestError) {
          setDigestError(data.digestError);
        }
      }

      const resolvedWorkspace = finalWorkspace ?? workspace;
      const failedCount = results.filter((result) => !result.ok).length;
      const totalProducts = results.reduce((sum, result) => sum + result.productsExtracted, 0);
      const totalChanges = results.reduce((sum, result) => sum + result.changesDetected, 0);

      if (failedCount > 0) {
        setBannerMessage({
          type: 'error',
          text: `Checked ${results.length} brand(s): ${failedCount} failed (see card details).`,
        });
      } else {
        setBannerMessage({
          type: 'info',
          text: resolvedWorkspace.isDemo
            ? 'DEMO DATA check complete — displaying 5-day price war, new arrivals, and digest.'
            : `Checked ${results.length} brand(s): ${totalProducts} product(s) extracted, ${totalChanges} change(s) detected.`,
        });
      }

      setIsChecking(false);
      setCheckStartedAt(null);

      if (!resolvedWorkspace.isDemo && results.some((result) => result.ok)) {
        await requestDigest(resolvedWorkspace, activePasscode);
      }
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to run check.',
      });
    } finally {
      setIsChecking(false);
      setCheckStartedAt(null);
    }
  }

  async function requestDigest(
    targetWorkspace: WorkspaceState | null,
    passcodeOverride?: string
  ): Promise<boolean> {
    const activePasscode = passcodeOverride ?? adminPasscodeRef.current;
    if (
      targetWorkspace &&
      !targetWorkspace.isDemo &&
      targetWorkspace.adminPasscodeRequired &&
      !activePasscode
    ) {
      promptForPasscode({ type: 'digest' });
      return false;
    }

    setIsRefreshingDigest(true);
    setDigestError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (targetWorkspace && !targetWorkspace.isDemo && activePasscode) {
        headers['X-Admin-Passcode'] = activePasscode;
      }

      const res = await fetch('/api/digest', {
        method: 'POST',
        headers,
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        workspace?: WorkspaceState;
        error?: string;
        passcodeRequired?: boolean;
      };
      if (
        res.status === 401 &&
        data.passcodeRequired &&
        targetWorkspace &&
        !targetWorkspace.isDemo
      ) {
        adminPasscodeRef.current = '';
        promptForPasscode(
          { type: 'digest' },
          activePasscode ? 'Incorrect passcode. Please try again.' : undefined
        );
        return false;
      }
      if (!res.ok || !data.workspace) {
        throw new Error(data.error || 'Could not refresh digest.');
      }
      setWorkspace(data.workspace);
      setDigestError(null);
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to refresh digest.';
      setDigestError(message);
      setBannerMessage({ type: 'error', text: message });
      return false;
    } finally {
      setIsRefreshingDigest(false);
    }
  }

  async function handleRefreshDigest(passcodeOverride?: string) {
    setBannerMessage(null);
    await requestDigest(workspace, passcodeOverride);
  }

  async function handleSubmitPasscode(e: FormEvent) {
    e.preventDefault();
    const cleaned = passcodeDraft.trim();
    if (!cleaned) {
      setPasscodeError('Please enter the passcode.');
      return;
    }
    adminPasscodeRef.current = cleaned;
    setPasscodeError(null);
    setPasscodeModalOpen(false);
    const pending = pendingActionRef.current;
    pendingActionRef.current = null;
    if (pending?.type === 'scrape') {
      await handleCheckNow(pending.competitorId, cleaned);
    } else if (pending?.type === 'digest') {
      await handleRefreshDigest(cleaned);
    } else if (pending?.type === 'reset-live') {
      await handleResetLiveData(cleaned);
    } else if (pending?.type === 'test') {
      try {
        const result = await handleTestSource(pending.input, cleaned);
        pending.resolve(result);
      } catch (err) {
        pending.reject(err instanceof Error ? err : new Error('Source test failed.'));
      }
    } else if (pending?.type === 'unlock') {
      pending.resolve(cleaned);
    }
  }

  function closePasscodeModal() {
    setPasscodeModalOpen(false);
    const pending = pendingActionRef.current;
    pendingActionRef.current = null;
    if (pending?.type === 'test') {
      pending.resolve(null);
    } else if (pending?.type === 'unlock') {
      pending.reject(new Error('Passcode entry cancelled.'));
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
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] text-stone-900">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onCheckNow={() => handleCheckNow()}
        isChecking={isChecking}
        canCheckNow={Boolean(workspace && workspace.competitors.length > 0)}
        autoRefresh={autoRefresh}
        onToggleAutoRefresh={() => setAutoRefresh((prev) => !prev)}
        checkProgress={checkProgress}
        elapsedSeconds={elapsedSeconds}
      />

      {/* Brand Context & Demo Mode Bar */}
      <div className="border-b border-stone-200 bg-white/75">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
            {workspace?.profile.name ? (
              <>
                <span className="font-display font-bold text-stone-900">
                  {workspace.profile.name}
                </span>
                <span aria-hidden="true" className="text-stone-400">·</span>
                <span className="text-xs text-stone-500 tabular-nums">
                  {workspace.competitors.length} tracked competitors
                </span>
              </>
            ) : (
              <span className="text-stone-600 text-sm">
                No fashion brand configured yet — add your watchlist or explore Demo Mode.
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 shrink-0">
            <div className="flex items-center gap-2">
              <label
                className={`inline-flex items-center gap-2 select-none ${
                  hasRequiredExchangeRates ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'
                }`}
              >
                <span className="text-xs font-semibold text-stone-700">
                  Show approx. PKR
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={effectiveShowApproxPkr}
                  disabled={!hasRequiredExchangeRates}
                  onClick={() => {
                    if (hasRequiredExchangeRates) {
                      setShowApproxPkr((prev) => !prev);
                    }
                  }}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#881337] disabled:cursor-not-allowed disabled:opacity-50 ${
                    effectiveShowApproxPkr ? 'bg-[#881337]' : 'bg-stone-300'
                  } ${hasRequiredExchangeRates ? 'cursor-pointer' : ''}`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      effectiveShowApproxPkr ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </label>

              {!hasRequiredExchangeRates && (
                <button
                  type="button"
                  onClick={() => setActiveTab('setup')}
                  className="text-xs text-[#881337] hover:underline cursor-pointer"
                >
                  Enter exchange rates in Setup
                </button>
              )}
            </div>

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
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#881337] ${
                  workspace?.isDemo ? 'bg-[#881337]' : 'bg-stone-300'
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

      {/* Clear DEMO DATA Banner */}
      {workspace?.isDemo && (
        <div className="bg-amber-50 border-b border-amber-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <p className="font-medium">
              <strong className="font-bold tracking-wide">DEMO DATA</strong> — 5 days of seeded history for 3 fictional Lahore fashion brands (price war, new arrivals, and removed items). Live mode stays completely separate.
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
            snapshots={workspace.snapshots}
            isDemo={workspace.isDemo}
            isChecking={isChecking}
            exchangeRates={exchangeRates}
            onChangeExchangeRates={handleChangeExchangeRates}
            pkrDisplay={pkrDisplay}
            onSaveSetup={async (p, c) => {
              await handleSaveSetup(p, c);
            }}
            onCheckSingleAfterSave={handleCheckSingleAfterSave}
            onTestSource={handleTestSource}
            onResetLiveData={handleResetLiveData}
            onAfterSaveNavigate={() => setActiveTab('dashboard')}
          />
        ) : activeTab === 'timeline' ? (
          <ChangeTimeline
            changes={workspace.changes}
            competitors={workspace.competitors}
            pkrDisplay={pkrDisplay}
          />
        ) : workspace.competitors.length === 0 ? (
          <section className="bg-white border border-stone-200 rounded-xl p-8 sm:p-12 text-center max-w-2xl mx-auto">
            <div className="w-12 h-12 rounded-xl bg-[#881337]/10 flex items-center justify-center mx-auto text-[#881337]">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 mt-5 text-balance">
              Track competitor sales, markdowns, and new arrivals automatically
            </h1>
            <p className="text-sm text-stone-600 mt-3 max-w-lg mx-auto leading-relaxed">
              Add your fashion brand and 2–4 competitor sale or new-arrival pages (like Khaadi, Bareeze, or Sapphire) to detect price drops, % OFF changes, and get an actionable digest.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('setup')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#881337] hover:bg-[#6D0E2B] rounded-lg transition-colors cursor-pointer"
              >
                <span>Set up your watchlist</span>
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
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    workspace.cronSecretConfigured ? 'bg-emerald-500' : 'bg-stone-400'
                  }`}
                />
                Daily check: {workspace.cronSecretConfigured ? 'on' : 'off'}
              </span>
              <span>
                Last automatic check: {formatAutomaticCheckTime(workspace.lastAutomaticCheckAt)}
              </span>
            </div>

            {/* Latest Digest at Top */}
            <DigestPanel
              digest={workspace.digest}
              brandName={workspace.profile.name}
              competitorNames={workspace.competitors.map((comp) => comp.name)}
              onRefreshDigest={() => handleRefreshDigest()}
              isRefreshing={isRefreshingDigest}
              hasSnapshots={workspace.snapshots.length > 0}
              error={digestError}
            />

            {/* Who Is Discounting Most */}
            <DiscountSummary
              competitors={workspace.competitors}
              snapshots={workspace.snapshots}
            />

            {/* Competitor Cards Grid */}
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
                  className="text-xs font-semibold text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
                >
                  Edit watchlist →
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {workspace.competitors.map((comp) => (
                  <CompetitorCard
                    key={comp.id}
                    competitor={comp}
                    latestSnapshot={getLatestSnapshotFor(comp.id)}
                    onInspectProducts={setInspectingCompetitor}
                    onCheckSingle={(id) => handleCheckNow(id)}
                    isChecking={isChecking}
                    checkState={checkStates[comp.id]}
                  />
                ))}
              </div>
              <p className="text-xs text-stone-500">
                {PKR_ESTIMATE_FOOTNOTE} Each scrape captures the top rendered products on the page
                (typically ~16 items).
              </p>
            </section>

            {/* Change Feed Preview */}
            <ChangeTimeline
              changes={workspace.changes}
              competitors={workspace.competitors}
              compact
              pkrDisplay={pkrDisplay}
              onViewAll={() => setActiveTab('timeline')}
            />
          </>
        )}
      </main>

      <ProductSnapshotModal
        competitor={inspectingCompetitor}
        snapshot={inspectingSnapshot}
        pkrDisplay={pkrDisplay}
        onClose={() => setInspectingCompetitor(null)}
      />

      {passcodeModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="passcode-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/45 p-4 backdrop-blur-sm"
          onClick={closePasscodeModal}
        >
          <form
            onSubmit={handleSubmitPasscode}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-6 shadow-lift space-y-4"
          >
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#881337]/10 text-[#881337]">
                <Lock className="h-5 w-5" />
              </span>
              <div>
                <h2 id="passcode-modal-title" className="font-display text-lg font-bold text-stone-900">
                  Live Check Passcode
                </h2>
                <p className="text-xs text-stone-500">
                  Enter the admin passcode once for this session to run live checks.
                </p>
              </div>
            </div>

            {passcodeError && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {passcodeError}
              </p>
            )}

            <div>
              <label htmlFor="admin-passcode-input" className="sr-only">
                Passcode
              </label>
              <input
                id="admin-passcode-input"
                type="password"
                autoFocus
                value={passcodeDraft}
                onChange={(e) => setPasscodeDraft(e.target.value)}
                placeholder="Enter passcode"
                className="w-full rounded-lg border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#881337] focus:outline-none focus:ring-2 focus:ring-[#881337]/25"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={closePasscodeModal}
                className="rounded-lg px-3.5 py-2 text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#881337] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D0E2B] cursor-pointer"
              >
                Continue
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
