import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ExternalLink,
  FlaskConical,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Store,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  BrandProfile,
  CheckSnapshot,
  Competitor,
  ExchangeRateInputs,
  PkrDisplayOptions,
  SourceTestResult,
} from '../types';
import {
  formatCurrencyPrice,
  formatRelativeTime,
  getDisplayUrl,
  isHomepageUrl,
} from '../utils/format';
import { brandAvatarClasses, brandCover, brandMonogram } from '../utils/imagery';
import { ProductsTable } from './ProductsTable';
import { EASE } from './motion';

interface BrandPreset {
  name: string;
  domain: string;
}

const PAKISTANI_BRAND_PRESETS: readonly BrandPreset[] = [
  { name: 'Gul Ahmed', domain: 'gulahmedshop.com' },
  { name: 'Alkaram Studio', domain: 'alkaramstudio.com' },
  { name: 'Sapphire', domain: 'sapphireonline.pk' },
  { name: 'Nishat Linen', domain: 'nishatlinen.com' },
  { name: 'Outfitters', domain: 'outfitters.com.pk' },
  { name: 'Limelight', domain: 'limelight.pk' },
  { name: 'Junaid Jamshed', domain: 'junaidjamshed.com' },
  { name: 'Maria B', domain: 'mariab.pk' },
  { name: 'Zellbury', domain: 'zellbury.com' },
  { name: 'Khaadi', domain: 'pk.khaadi.com' },
  { name: 'Bareeze', domain: 'www.bareeze.com' },
];

interface EditableCompetitor {
  id?: string;
  uid: string;
  name: string;
  url: string;
  presetDomain?: string;
}

let rowUid = 0;
function nextUid(): string {
  rowUid += 1;
  return `row-${rowUid}-${Date.now()}`;
}

interface SetupViewProps {
  profile: BrandProfile;
  competitors: Competitor[];
  snapshots: CheckSnapshot[];
  isDemo: boolean;
  isChecking: boolean;
  exchangeRates: ExchangeRateInputs;
  onChangeExchangeRates: (next: ExchangeRateInputs) => void;
  pkrDisplay: PkrDisplayOptions;
  onSaveSetup: (
    profile: BrandProfile,
    competitors: Array<{ id?: string; name: string; url: string }>
  ) => Promise<void>;
  onCheckSingleAfterSave: (
    profile: BrandProfile,
    competitors: Array<{ id?: string; name: string; url: string }>,
    competitorIndex: number
  ) => Promise<void>;
  onTestSource: (input: {
    id?: string;
    name: string;
    url: string;
  }) => Promise<SourceTestResult | null>;
  onResetLiveData: () => Promise<boolean>;
  onAfterSaveNavigate: () => void;
}

function rowsFromCompetitors(competitors: Competitor[]): EditableCompetitor[] {
  if (competitors.length > 0) {
    return competitors.map((c) => ({
      id: c.id,
      uid: c.id,
      name: c.name,
      url: c.url,
    }));
  }
  return [
    { uid: nextUid(), name: 'Bareeze', url: 'https://www.bareeze.com/sale' },
    { uid: nextUid(), name: 'Khaadi', url: 'https://pk.khaadi.com/sale' },
  ];
}

export function SetupView({
  profile,
  competitors,
  snapshots,
  isDemo,
  isChecking,
  exchangeRates,
  onChangeExchangeRates,
  pkrDisplay,
  onSaveSetup,
  onCheckSingleAfterSave,
  onTestSource,
  onResetLiveData,
  onAfterSaveNavigate,
}: SetupViewProps) {
  const [brandName, setBrandName] = useState(profile.name);
  const [rows, setRows] = useState<EditableCompetitor[]>(() => rowsFromCompetitors(competitors));

  const [saveLoading, setSaveLoading] = useState(false);
  const [checkingRowIndex, setCheckingRowIndex] = useState<number | null>(null);
  const [testingRowUid, setTestingRowUid] = useState<string | null>(null);
  const [testResultsByUid, setTestResultsByUid] = useState<Record<string, SourceTestResult>>({});
  const [testErrorByUid, setTestErrorByUid] = useState<Record<string, string>>({});
  const [pendingFocusUid, setPendingFocusUid] = useState<string | null>(null);
  const [confirmResetLive, setConfirmResetLive] = useState(false);
  const [resetLiveLoading, setResetLiveLoading] = useState(false);
  const [selectedPreviewCompId, setSelectedPreviewCompId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const urlInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (!pendingFocusUid) return;
    const input = urlInputRefs.current[pendingFocusUid];
    if (input) {
      input.focus();
      setPendingFocusUid(null);
    }
  }, [pendingFocusUid, rows]);

  const competitorsSignature = competitors
    .map((c) => `${c.id}:${c.name}:${c.url}`)
    .join('|');

  useEffect(() => {
    setBrandName(profile.name);
    setRows(rowsFromCompetitors(competitors));
    setSaveError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.name, competitorsSignature]);

  const latestSnapshotsByComp = new Map<string, CheckSnapshot>();
  for (const snap of snapshots) {
    const existing = latestSnapshotsByComp.get(snap.competitorId);
    if (!existing || snap.capturedAt > existing.capturedAt) {
      latestSnapshotsByComp.set(snap.competitorId, snap);
    }
  }

  const competitorsWithSnapshots = competitors.filter((c) => latestSnapshotsByComp.has(c.id));

  const activePreviewComp =
    competitorsWithSnapshots.find((c) => c.id === selectedPreviewCompId) ??
    competitorsWithSnapshots[0] ??
    null;

  const activePreviewSnapshot = activePreviewComp
    ? latestSnapshotsByComp.get(activePreviewComp.id)
    : undefined;

  const filledRowsCount = rows.filter((r) => r.name.trim() || r.url.trim()).length;

  const isWatchlistFull = rows.length >= 5;

  const handleAddRow = () => {
    if (rows.length >= 5) return;
    const uid = nextUid();
    setRows((prev) => [...prev, { uid, name: '', url: '' }]);
    setPendingFocusUid(uid);
  };

  const handleQuickAddPreset = (brandNameValue: string) => {
    const preset = PAKISTANI_BRAND_PRESETS.find((b) => b.name === brandNameValue);
    if (!preset) return;

    setSaveError(null);
    setSaveSuccess(null);

    const hasSingleBlankRow =
      rows.length === 1 && !rows[0].name.trim() && !rows[0].url.trim();

    if (hasSingleBlankRow) {
      const targetUid = rows[0].uid;
      setRows([
        {
          uid: targetUid,
          name: preset.name,
          url: '',
          presetDomain: preset.domain,
        },
      ]);
      setPendingFocusUid(targetUid);
      return;
    }

    if (rows.length >= 5) return;
    const newUid = nextUid();
    setRows((prev) => [
      ...prev,
      {
        uid: newUid,
        name: preset.name,
        url: '',
        presetDomain: preset.domain,
      },
    ]);
    setPendingFocusUid(newUid);
  };

  const handleRemoveRow = (index: number) => {
    const targetUid = rows[index]?.uid;
    if (targetUid) {
      setTestResultsByUid((prev) => {
        const next = { ...prev };
        delete next[targetUid];
        return next;
      });
      setTestErrorByUid((prev) => {
        const next = { ...prev };
        delete next[targetUid];
        return next;
      });
    }
    setRows((prev) => {
      const next = prev.filter((_, idx) => idx !== index);
      return next.length > 0 ? next : [{ uid: nextUid(), name: '', url: '' }];
    });
  };

  const handleUpdateRow = (index: number, field: 'name' | 'url', value: string) => {
    const targetUid = rows[index]?.uid;
    if (field === 'url' && targetUid) {
      setTestErrorByUid((prev) => {
        if (!prev[targetUid]) return prev;
        const next = { ...prev };
        delete next[targetUid];
        return next;
      });
    }
    setRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  };

  const handleTestRow = async (index: number) => {
    const row = rows[index];
    if (!row) return;

    const trimmedUrl = row.url.trim();
    if (!trimmedUrl) {
      setTestErrorByUid((prev) => ({
        ...prev,
        [row.uid]: 'Enter a Sale or category page URL before testing.',
      }));
      return;
    }
    if (!trimmedUrl.toLowerCase().startsWith('https://')) {
      setTestErrorByUid((prev) => ({
        ...prev,
        [row.uid]: 'Competitor URLs must start with https://',
      }));
      return;
    }

    setTestingRowUid(row.uid);
    setTestErrorByUid((prev) => {
      const next = { ...prev };
      delete next[row.uid];
      return next;
    });

    try {
      const result = await onTestSource({
        id: row.id,
        name: row.name.trim() || 'Competitor',
        url: trimmedUrl,
      });
      if (result) {
        setTestResultsByUid((prev) => ({ ...prev, [row.uid]: result }));
      }
    } catch (err) {
      setTestErrorByUid((prev) => ({
        ...prev,
        [row.uid]: err instanceof Error ? err.message : 'Source test failed.',
      }));
    } finally {
      setTestingRowUid(null);
    }
  };

  const handleConfirmResetLiveData = async () => {
    setSaveError(null);
    setSaveSuccess(null);
    setResetLiveLoading(true);
    try {
      const ok = await onResetLiveData();
      if (ok) {
        setConfirmResetLive(false);
        setTestResultsByUid({});
        setTestErrorByUid({});
        setSaveSuccess('Live snapshots and changes cleared. Demo Mode data was not touched.');
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not reset live data.');
    } finally {
      setResetLiveLoading(false);
    }
  };

  const handleCheckRow = async (index: number) => {
    setSaveError(null);
    setSaveSuccess(null);

    const row = rows[index];
    if (!brandName.trim()) {
      setSaveError('Please enter your fashion brand name.');
      return;
    }
    if (!row?.name.trim() || !row?.url.trim()) {
      setSaveError('Enter both a brand name and a sale URL before checking.');
      return;
    }

    const nonEmptyRows = rows.filter((r) => r.name.trim() || r.url.trim());
    if (nonEmptyRows.length > 5) {
      setSaveError('You can track up to 5 competitor URLs.');
      return;
    }
    const invalidRow = nonEmptyRows.find(
      (r) => !r.url.trim().toLowerCase().startsWith('https://')
    );
    if (invalidRow) {
      setSaveError('Competitor URLs must start with https://');
      return;
    }
    const targetNonEmptyIndex = nonEmptyRows.indexOf(row);

    const payloadCompetitors = nonEmptyRows.map((r) => ({
      ...(r.id ? { id: r.id } : {}),
      name: r.name.trim(),
      url: r.url.trim(),
    }));

    setCheckingRowIndex(index);
    try {
      await onCheckSingleAfterSave(
        { name: brandName.trim() },
        payloadCompetitors,
        targetNonEmptyIndex
      );
      if (row.id) {
        setSelectedPreviewCompId(row.id);
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Check failed.');
    } finally {
      setCheckingRowIndex(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(null);

    const nonEmptyRows = rows.filter((r) => r.name.trim() || r.url.trim());
    if (!brandName.trim()) {
      setSaveError('Please enter your fashion brand name.');
      return;
    }
    if (nonEmptyRows.length === 0) {
      setSaveError('Add at least 1 competitor sale or new-arrivals URL.');
      return;
    }
    if (nonEmptyRows.length > 5) {
      setSaveError('You can track up to 5 competitor URLs.');
      return;
    }
    if (nonEmptyRows.some((r) => !r.url.trim().toLowerCase().startsWith('https://'))) {
      setSaveError('Competitor URLs must start with https://');
      return;
    }

    const payloadCompetitors = nonEmptyRows.map((r) => ({
      ...(r.id ? { id: r.id } : {}),
      name: r.name.trim(),
      url: r.url.trim(),
    }));

    setSaveLoading(true);
    try {
      await onSaveSetup({ name: brandName.trim() }, payloadCompetitors);
      setSaveSuccess('Watchlist saved. Click Check now on any competitor or go to Dashboard.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save setup.');
    } finally {
      setSaveLoading(false);
    }
  };

  const steps = [
    { label: 'Add your brand', done: Boolean(brandName.trim()) },
    { label: 'Add competitors', done: filledRowsCount > 0 },
    { label: 'Run a check', done: snapshots.length > 0 },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: EASE }}
        className="flex flex-wrap items-center gap-2"
      >
        {steps.map((step, idx) => (
          <div key={step.label} className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                step.done
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-stone-200 bg-white text-stone-600'
              }`}
            >
              <span
                className={`grid h-4 w-4 place-items-center rounded-full text-[10px] font-bold ${
                  step.done ? 'bg-emerald-500 text-white' : 'bg-stone-200 text-stone-600'
                }`}
              >
                {step.done ? <Check className="h-2.5 w-2.5" /> : idx + 1}
              </span>
              {step.label}
            </span>
            {idx < steps.length - 1 && (
              <ArrowRight className="h-3.5 w-3.5 text-stone-300" aria-hidden="true" />
            )}
          </div>
        ))}
      </motion.div>

      <motion.form
        onSubmit={handleSubmit}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: EASE, delay: 0.05 }}
        className="relative overflow-hidden rounded-2xl border border-stone-200/90 bg-white p-6 shadow-soft sm:p-8"
      >
        <div aria-hidden className="absolute inset-x-0 top-0 h-1 animate-gradient bg-[linear-gradient(90deg,#881337,#c6a15b,#881337)]" />

        <div className="flex items-start gap-3 border-b border-stone-100 pb-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#881337]/[0.08] text-[#881337]">
            <Store className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-display text-2xl font-bold text-stone-900">
              Brand &amp; Competitor Setup
            </h2>
            <p className="mt-1 text-sm text-stone-500">
              Configure your brand and competitor sale or new-arrivals URLs, then click Check now to
              inspect parsed products.
            </p>
          </div>
        </div>

        <div className="mt-5">
          <label
            htmlFor="owner-brand-name"
            className="mb-1.5 block text-xs font-semibold text-stone-700"
          >
            My brand name
          </label>
          <div className="relative">
            <Store className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              id="owner-brand-name"
              type="text"
              maxLength={60}
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="e.g. Sadaf Atelier"
              className="w-full rounded-lg border border-stone-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-stone-900 placeholder:text-stone-400 transition focus:border-[#881337] focus:outline-none focus:ring-2 focus:ring-[#881337]/25"
            />
          </div>
        </div>

        <div className="mt-6 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-stone-900">
                Competitor sale / new-arrivals pages
              </h3>
              <p className="text-xs text-stone-500 tabular-nums">
                {isWatchlistFull
                  ? '5 of 5 used'
                  : `${filledRowsCount} of 5 competitor URLs configured`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <label htmlFor="quick-add-brand" className="sr-only">
                  Quick add Pakistani fashion brand
                </label>
                <select
                  id="quick-add-brand"
                  value=""
                  disabled={isWatchlistFull}
                  onChange={(e) => handleQuickAddPreset(e.target.value)}
                  className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition focus:border-[#881337] focus:outline-none focus:ring-2 focus:ring-[#881337]/25 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  <option value="">
                    {isWatchlistFull ? 'Quick add (5 of 5 used)' : 'Quick add…'}
                  </option>
                  {PAKISTANI_BRAND_PRESETS.map((preset) => (
                    <option key={preset.name} value={preset.name}>
                      {preset.name} ({preset.domain})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleAddRow}
                disabled={isWatchlistFull}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-stone-100 px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-200 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add competitor</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <AnimatePresence initial={false}>
              {rows.map((row, index) => {
                const savedComp = row.id ? competitors.find((c) => c.id === row.id) : undefined;
                const isRowChecking = checkingRowIndex === index || isChecking;
                const isRowTesting = testingRowUid === row.uid;
                const showPresetHint = Boolean(row.presetDomain && !row.url.trim());
                const showHomepageWarning = isHomepageUrl(row.url);
                const testResult = testResultsByUid[row.uid];
                const testError = testErrorByUid[row.uid];

                const verdictBadge =
                  testResult?.verdict === 'good'
                    ? {
                        label: 'Good source',
                        classes: 'border-emerald-200 bg-emerald-50 text-emerald-800',
                      }
                    : testResult?.verdict === 'partial'
                      ? {
                          label: 'Partial',
                          classes: 'border-amber-200 bg-amber-50 text-amber-800',
                        }
                      : testResult
                        ? {
                            label: 'No prices found',
                            classes: 'border-red-200 bg-red-50 text-red-800',
                          }
                        : null;

                return (
                  <motion.div
                    key={row.uid}
                    layout
                    initial={{ opacity: 0, y: 10, height: 0 }}
                    animate={{ opacity: 1, y: 0, height: 'auto' }}
                    exit={{ opacity: 0, y: -8, height: 0 }}
                    transition={{ duration: 0.3, ease: EASE }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-2 rounded-xl border border-stone-200/80 bg-gradient-to-br from-stone-50 to-white p-3">
                      <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
                        <span className="grid h-7 w-7 shrink-0 place-items-center self-start rounded-lg bg-[#881337]/[0.08] font-mono text-xs font-bold text-[#881337] sm:self-auto">
                          {index + 1}
                        </span>
                        <input
                          type="text"
                          maxLength={60}
                          value={row.name}
                          onChange={(e) => handleUpdateRow(index, 'name', e.target.value)}
                          placeholder="Brand name (e.g. Bareeze)"
                          aria-label={`Competitor ${index + 1} name`}
                          className="rounded-md border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 transition focus:border-[#881337] focus:outline-none focus:ring-2 focus:ring-[#881337]/25 sm:w-44"
                        />
                        <input
                          ref={(el) => {
                            urlInputRefs.current[row.uid] = el;
                          }}
                          type="url"
                          maxLength={299}
                          value={row.url}
                          onChange={(e) => handleUpdateRow(index, 'url', e.target.value)}
                          placeholder={
                            row.presetDomain
                              ? `Paste ${row.presetDomain} Sale or category URL`
                              : 'https://www.bareeze.com/sale'
                          }
                          aria-label={`Competitor ${index + 1} sale or new-arrivals URL`}
                          className="flex-1 rounded-md border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 transition focus:border-[#881337] focus:outline-none focus:ring-2 focus:ring-[#881337]/25"
                        />

                        <div className="flex shrink-0 items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleTestRow(index)}
                            disabled={isRowTesting || isRowChecking}
                            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-stone-200 bg-white px-2.5 py-2 text-xs font-semibold text-stone-700 transition-colors hover:border-[#881337]/40 hover:text-[#881337] disabled:opacity-50 cursor-pointer"
                          >
                            <FlaskConical
                              className={`h-3.5 w-3.5 ${isRowTesting ? 'animate-pulse' : ''}`}
                            />
                            <span>{isRowTesting ? 'Testing…' : 'Test source'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCheckRow(index)}
                            disabled={isRowChecking || isRowTesting}
                            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-gradient-to-br from-[#881337] to-[#6d0e2b] px-3 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 ${
                                checkingRowIndex === index ? 'animate-spin' : ''
                              }`}
                            />
                            <span>{checkingRowIndex === index ? 'Checking…' : 'Check now'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRemoveRow(index)}
                            aria-label={`Remove competitor ${index + 1}`}
                            className="rounded-md p-2 text-stone-400 transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {showPresetHint && (
                        <p className="text-xs text-stone-600 pl-9">
                          Paste this brand&apos;s Sale or category page URL (not the homepage)
                          {row.presetDomain ? ` — ${row.presetDomain}` : ''}.
                        </p>
                      )}

                      {showHomepageWarning && (
                        <div
                          role="status"
                          className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                        >
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                          <span>
                            Homepages rotate products and can create fake &apos;new arrivals&apos;.
                            Use a Sale or category page.
                          </span>
                        </div>
                      )}

                      {testError && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
                        >
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                          <span>{testError}</span>
                        </div>
                      )}

                      {testResult && verdictBadge && (
                        <div className="rounded-lg border border-stone-200 bg-white p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${verdictBadge.classes}`}
                              >
                                {verdictBadge.label}
                              </span>

                              {testResult.detectedCurrency && (
                                <span className="inline-flex items-center rounded bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-bold text-stone-800">
                                  {testResult.detectedCurrency}
                                </span>
                              )}

                              {testResult.detectedCurrency === 'PKR' && (
                                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                                  Rs prices
                                </span>
                              )}
                            </div>

                            <span className="text-xs text-stone-500 tabular-nums">
                              {testResult.productsFound} found · {testResult.productsWithPrice} with
                              price · {testResult.discountedCount} discounted
                            </span>
                          </div>

                          {testResult.samples.length > 0 && (
                            <ul className="divide-y divide-stone-100 text-xs">
                              {testResult.samples.map((sample, sIdx) => {
                                const sampleHref = getDisplayUrl(row.url, sample.productUrl);
                                const priceLabel = formatCurrencyPrice(
                                  sample.currentPrice,
                                  sample.currency,
                                  pkrDisplay
                                );
                                return (
                                  <li
                                    key={`${sample.name}-${sIdx}`}
                                    className="flex items-center justify-between gap-3 py-1.5"
                                  >
                                    <div className="min-w-0 truncate">
                                      {sampleHref ? (
                                        <a
                                          href={sampleHref}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 font-medium text-stone-800 hover:text-[#881337]"
                                        >
                                          <span className="truncate">{sample.name}</span>
                                          <ExternalLink className="h-3 w-3 shrink-0 text-stone-400" />
                                        </a>
                                      ) : (
                                        <span className="font-medium text-stone-800">
                                          {sample.name}
                                        </span>
                                      )}
                                    </div>
                                    <span className="shrink-0 font-mono text-stone-600 tabular-nums">
                                      {priceLabel}
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      )}

                      {savedComp?.lastError && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
                        >
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                          <span>{savedComp.lastError}</span>
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-stone-200/80 bg-stone-50/60 p-4">
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold text-stone-900">Exchange rate</h3>
            <p className="text-xs text-stone-500">
              Enter your own USD and GBP to PKR rates for display-only approximate Rupee prices.
            </p>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="exchange-rate-usd"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                USD to PKR
              </label>
              <input
                id="exchange-rate-usd"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={exchangeRates.USD}
                onChange={(e) =>
                  onChangeExchangeRates({ ...exchangeRates, USD: e.target.value })
                }
                placeholder="Enter PKR per 1 USD"
                className="w-full rounded-md border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 transition focus:border-[#881337] focus:outline-none focus:ring-2 focus:ring-[#881337]/25"
              />
            </div>

            <div>
              <label
                htmlFor="exchange-rate-gbp"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                GBP to PKR
              </label>
              <input
                id="exchange-rate-gbp"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={exchangeRates.GBP}
                onChange={(e) =>
                  onChangeExchangeRates({ ...exchangeRates, GBP: e.target.value })
                }
                placeholder="Enter PKR per 1 GBP"
                className="w-full rounded-md border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 transition focus:border-[#881337] focus:outline-none focus:ring-2 focus:ring-[#881337]/25"
              />
            </div>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {saveError && (
            <motion.div
              key="save-error"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              role="alert"
              className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
            >
              {saveError}
            </motion.div>
          )}

          {saveSuccess && (
            <motion.div
              key="save-success"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              role="status"
              className="mt-5 flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                {saveSuccess}
              </span>
              <button
                type="button"
                onClick={onAfterSaveNavigate}
                className="shrink-0 whitespace-nowrap font-semibold underline cursor-pointer"
              >
                Go to Dashboard →
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {confirmResetLive && (
          <div
            role="alertdialog"
            aria-label="Confirm live data reset"
            className="mt-5 flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between"
          >
            <span>
              Clear all live snapshots and changes? Demo Mode data will not be touched.
            </span>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetLive(false)}
                disabled={resetLiveLoading}
                className="rounded-md px-3 py-1.5 font-medium text-stone-700 hover:bg-amber-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmResetLiveData}
                disabled={resetLiveLoading}
                className="rounded-md bg-red-700 px-3 py-1.5 font-semibold text-white hover:bg-red-800 disabled:opacity-50 cursor-pointer"
              >
                {resetLiveLoading ? 'Resetting…' : 'Confirm reset'}
              </button>
            </div>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-stone-500">
              {isDemo
                ? 'Editing DEMO DATA watchlist (live workspace remains separate).'
                : 'Saved locally on the server.'}
            </span>

            <button
              type="button"
              onClick={() => setConfirmResetLive(true)}
              disabled={resetLiveLoading || saveLoading}
              className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-red-300 hover:text-red-700 disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset live data</span>
            </button>
          </div>

          <motion.button
            type="submit"
            disabled={saveLoading}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="shrink-0 whitespace-nowrap rounded-lg bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
          >
            {saveLoading ? 'Saving…' : 'Save watchlist'}
          </motion.button>
        </div>
      </motion.form>

      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: EASE, delay: 0.1 }}
        aria-labelledby="parsed-products-heading"
        className="overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-soft"
      >
        <div className="flex flex-col justify-between gap-3 border-b border-stone-200/80 px-6 py-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            {activePreviewComp ? (
              <span
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg text-xs font-bold shadow-sm ${brandAvatarClasses(
                  activePreviewComp.name
                )}`}
              >
                {brandMonogram(activePreviewComp.name)}
              </span>
            ) : (
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#c6a15b]/15 text-[#a8843f]">
                <Sparkles className="h-5 w-5" />
              </span>
            )}
            <div>
              <h3
                id="parsed-products-heading"
                className="font-display text-lg font-bold text-stone-900"
              >
                Parsed Products
                {activePreviewComp && (
                  <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 align-middle text-[10px] font-semibold text-stone-600">
                    {brandMonogram(activePreviewComp.name)}
                  </span>
                )}
              </h3>
              <p className="mt-0.5 text-xs text-stone-500 tabular-nums">
                {activePreviewSnapshot
                  ? `${activePreviewComp?.name} · ${activePreviewSnapshot.products.length} products · Checked ${formatRelativeTime(activePreviewSnapshot.capturedAt)}`
                  : 'Click Check now on a competitor above to scrape and inspect its parsed products table.'}
              </p>
            </div>
          </div>

          {competitorsWithSnapshots.length > 1 && (
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-stone-100 p-1">
              {competitorsWithSnapshots.map((comp) => (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => setSelectedPreviewCompId(comp.id)}
                  className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    activePreviewComp?.id === comp.id
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {comp.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <ProductsTable
          products={activePreviewSnapshot?.products ?? []}
          competitorUrl={activePreviewComp?.url}
          pkrDisplay={pkrDisplay}
        />
      </motion.section>
    </div>
  );
}
