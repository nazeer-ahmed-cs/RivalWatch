import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { BrandProfile, CheckSnapshot, Competitor } from '../types';
import { formatRelativeTime } from '../utils/format';
import { ProductsTable } from './ProductsTable';

interface EditableCompetitor {
  id?: string;
  name: string;
  url: string;
}

interface SetupViewProps {
  profile: BrandProfile;
  competitors: Competitor[];
  snapshots: CheckSnapshot[];
  isDemo: boolean;
  isChecking: boolean;
  onSaveSetup: (
    profile: BrandProfile,
    competitors: EditableCompetitor[]
  ) => Promise<void>;
  onCheckSingleAfterSave: (
    profile: BrandProfile,
    competitors: EditableCompetitor[],
    competitorIndex: number
  ) => Promise<void>;
  onAfterSaveNavigate: () => void;
}

export function SetupView({
  profile,
  competitors,
  snapshots,
  isDemo,
  isChecking,
  onSaveSetup,
  onCheckSingleAfterSave,
  onAfterSaveNavigate,
}: SetupViewProps) {
  const [brandName, setBrandName] = useState(profile.name);
  const [rows, setRows] = useState<EditableCompetitor[]>(() =>
    competitors.length > 0
      ? competitors.map((c) => ({ id: c.id, name: c.name, url: c.url }))
      : [
          { name: 'Bareeze', url: 'https://www.bareeze.com/sale' },
          { name: 'Khaadi', url: 'https://pk.khaadi.com/' },
        ]
  );

  const [saveLoading, setSaveLoading] = useState(false);
  const [checkingRowIndex, setCheckingRowIndex] = useState<number | null>(null);
  const [selectedPreviewCompId, setSelectedPreviewCompId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  useEffect(() => {
    setBrandName(profile.name);
    setRows(
      competitors.length > 0
        ? competitors.map((c) => ({ id: c.id, name: c.name, url: c.url }))
        : [
            { name: 'Bareeze', url: 'https://www.bareeze.com/sale' },
            { name: 'Khaadi', url: 'https://pk.khaadi.com/' },
          ]
    );
    setSaveError(null);
  }, [profile.name, competitors]);

  // Select the most recently checked competitor that has a snapshot
  const latestSnapshotsByComp = new Map<string, CheckSnapshot>();
  for (const snap of snapshots) {
    const existing = latestSnapshotsByComp.get(snap.competitorId);
    if (!existing || snap.capturedAt > existing.capturedAt) {
      latestSnapshotsByComp.set(snap.competitorId, snap);
    }
  }

  const competitorsWithSnapshots = competitors.filter((c) =>
    latestSnapshotsByComp.has(c.id)
  );

  const activePreviewComp =
    competitorsWithSnapshots.find((c) => c.id === selectedPreviewCompId) ??
    competitorsWithSnapshots[0] ??
    null;

  const activePreviewSnapshot = activePreviewComp
    ? latestSnapshotsByComp.get(activePreviewComp.id)
    : undefined;

  const filledRowsCount = rows.filter((r) => r.name.trim() || r.url.trim()).length;

  const handleAddRow = () => {
    if (rows.length >= 6) return;
    setRows((prev) => [...prev, { name: '', url: '' }]);
  };

  const handleRemoveRow = (index: number) => {
    setRows((prev) => {
      const next = prev.filter((_, idx) => idx !== index);
      return next.length > 0 ? next : [{ name: '', url: '' }];
    });
  };

  const handleUpdateRow = (index: number, field: 'name' | 'url', value: string) => {
    setRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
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
    const targetNonEmptyIndex = nonEmptyRows.indexOf(row);

    setCheckingRowIndex(index);
    try {
      await onCheckSingleAfterSave(
        { name: brandName.trim() },
        nonEmptyRows,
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

    setSaveLoading(true);
    try {
      await onSaveSetup({ name: brandName.trim() }, nonEmptyRows);
      setSaveSuccess('Watchlist saved. Click Check now on any competitor or go to Dashboard.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save setup.');
    } finally {
      setSaveLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-6"
      >
        <div className="border-b border-stone-100 pb-4">
          <h2 className="font-display text-2xl font-bold text-stone-900">
            Brand &amp; Competitor Setup
          </h2>
          <p className="text-sm text-stone-500 mt-1">
            Configure your brand and competitor sale or new-arrivals URLs, then click Check now to inspect parsed products.
          </p>
        </div>

        <div>
          <label
            htmlFor="owner-brand-name"
            className="block text-xs font-semibold text-stone-700 mb-1.5"
          >
            My brand name
          </label>
          <input
            id="owner-brand-name"
            type="text"
            value={brandName}
            onChange={(e) => setBrandName(e.target.value)}
            placeholder="e.g. Sadaf Atelier"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-200 rounded-lg text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#881337]/25 focus:border-[#881337]"
          />
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-stone-900">
                Competitor sale / new-arrivals pages
              </h3>
              <p className="text-xs text-stone-500 tabular-nums">
                {filledRowsCount} of 6 competitor URLs configured
              </p>
            </div>

            <button
              type="button"
              onClick={handleAddRow}
              disabled={rows.length >= 6}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add competitor</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {rows.map((row, index) => {
              const savedComp = row.id
                ? competitors.find((c) => c.id === row.id)
                : undefined;
              const isRowChecking = checkingRowIndex === index || isChecking;

              return (
                <div
                  key={row.id || `row-${index}`}
                  className="p-3 rounded-lg bg-stone-50 border border-stone-200/80 space-y-2"
                >
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <input
                      type="text"
                      value={row.name}
                      onChange={(e) => handleUpdateRow(index, 'name', e.target.value)}
                      placeholder="Brand name (e.g. Bareeze)"
                      aria-label={`Competitor ${index + 1} name`}
                      className="sm:w-44 px-3 py-2 text-sm bg-white border border-stone-200 rounded-md text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#881337]/25 focus:border-[#881337]"
                    />
                    <input
                      type="url"
                      value={row.url}
                      onChange={(e) => handleUpdateRow(index, 'url', e.target.value)}
                      placeholder="https://www.bareeze.com/sale"
                      aria-label={`Competitor ${index + 1} sale or new-arrivals URL`}
                      className="flex-1 px-3 py-2 text-sm bg-white border border-stone-200 rounded-md text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#881337]/25 focus:border-[#881337]"
                    />

                    <div className="flex items-center justify-end gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCheckRow(index)}
                        disabled={isRowChecking}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#881337] hover:bg-[#6D0E2B] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            checkingRowIndex === index ? 'animate-spin' : ''
                          }`}
                        />
                        <span>
                          {checkingRowIndex === index ? 'Checking…' : 'Check now'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemoveRow(index)}
                        aria-label={`Remove competitor ${index + 1}`}
                        className="p-2 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {savedComp?.lastError && (
                    <div
                      role="alert"
                      className="px-3 py-2 rounded-md bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-800"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                      <span>{savedComp.lastError}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {saveError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
          >
            {saveError}
          </div>
        )}

        {saveSuccess && (
          <div
            role="status"
            className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3 text-xs text-emerald-800"
          >
            <span>{saveSuccess}</span>
            <button
              type="button"
              onClick={onAfterSaveNavigate}
              className="font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Go to Dashboard →
            </button>
          </div>
        )}

        <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100">
          <span className="text-xs text-stone-500">
            {isDemo
              ? 'Editing DEMO DATA watchlist (live workspace remains separate).'
              : 'Saved locally on the server.'}
          </span>

          <button
            type="submit"
            disabled={saveLoading}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {saveLoading ? 'Saving…' : 'Save watchlist'}
          </button>
        </div>
      </form>

      {/* Inline Parsed Products Table */}
      <section
        aria-labelledby="parsed-products-heading"
        className="bg-white border border-stone-200 rounded-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-stone-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3
              id="parsed-products-heading"
              className="font-display text-lg font-bold text-stone-900"
            >
              Parsed Products
            </h3>
            <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
              {activePreviewSnapshot
                ? `${activePreviewComp?.name} · ${activePreviewSnapshot.products.length} products · Checked ${formatRelativeTime(activePreviewSnapshot.capturedAt)}`
                : 'Click Check now on a competitor above to scrape and inspect its parsed products table.'}
            </p>
          </div>

          {competitorsWithSnapshots.length > 1 && (
            <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 rounded-lg">
              {competitorsWithSnapshots.map((comp) => (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => setSelectedPreviewCompId(comp.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activePreviewComp?.id === comp.id
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {comp.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <ProductsTable products={activePreviewSnapshot?.products ?? []} />
      </section>
    </div>
  );
}
