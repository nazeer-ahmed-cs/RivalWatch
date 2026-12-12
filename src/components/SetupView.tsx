import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { BrandProfile, Competitor } from '../types';

interface EditableCompetitor {
  id?: string;
  name: string;
  url: string;
}

interface SetupViewProps {
  profile: BrandProfile;
  competitors: Competitor[];
  isDemo: boolean;
  onSaveSetup: (
    profile: BrandProfile,
    competitors: EditableCompetitor[]
  ) => Promise<void>;
  onAfterSaveNavigate: () => void;
}

export function SetupView({
  profile,
  competitors,
  isDemo,
  onSaveSetup,
  onAfterSaveNavigate,
}: SetupViewProps) {
  const [brandName, setBrandName] = useState(profile.name);
  const [rows, setRows] = useState<EditableCompetitor[]>(() =>
    competitors.length > 0
      ? competitors.map((c) => ({ id: c.id, name: c.name, url: c.url }))
      : [{ name: '', url: '' }]
  );

  const [saveLoading, setSaveLoading] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  useEffect(() => {
    setBrandName(profile.name);
    setRows(
      competitors.length > 0
        ? competitors.map((c) => ({ id: c.id, name: c.name, url: c.url }))
        : [{ name: '', url: '' }]
    );
    setSaveError(null);
    setSaveSuccess(null);
  }, [profile.name, competitors]);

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
      setSaveError('Add at least 1 competitor sale or new-arrivals URL (2–4 recommended).');
      return;
    }

    setSaveLoading(true);
    try {
      await onSaveSetup({ name: brandName.trim() }, nonEmptyRows);
      setSaveSuccess('Brand watchlist saved. Head to Dashboard or click Check now.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save setup.');
    } finally {
      setSaveLoading(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-3xl mx-auto bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-6"
    >
      <div className="border-b border-stone-100 pb-4">
        <h2 className="font-display text-2xl font-bold text-stone-900">
          Brand &amp; Competitor Watchlist
        </h2>
        <p className="text-sm text-stone-500 mt-1">
          Enter your Pakistani fashion brand name and 2–4 competitor sale or new-arrival URLs (e.g. Khaadi, Bareeze, Sapphire).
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
              {filledRowsCount} of 6 competitor URLs configured (2–4 recommended)
            </p>
          </div>

          <button
            type="button"
            onClick={handleAddRow}
            disabled={rows.length >= 6}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add brand</span>
          </button>
        </div>

        <div className="space-y-2.5">
          {rows.map((row, index) => (
            <div
              key={row.id || `row-${index}`}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 p-3 rounded-lg bg-stone-50 border border-stone-200/80"
            >
              <input
                type="text"
                value={row.name}
                onChange={(e) => handleUpdateRow(index, 'name', e.target.value)}
                placeholder="Brand name (e.g. Khaadi)"
                aria-label={`Competitor ${index + 1} name`}
                className="sm:w-48 px-3 py-2 text-sm bg-white border border-stone-200 rounded-md text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#881337]/25 focus:border-[#881337]"
              />
              <input
                type="url"
                value={row.url}
                onChange={(e) => handleUpdateRow(index, 'url', e.target.value)}
                placeholder="https://brand.com/collections/sale"
                aria-label={`Competitor ${index + 1} sale or new-arrivals URL`}
                className="flex-1 px-3 py-2 text-sm bg-white border border-stone-200 rounded-md text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#881337]/25 focus:border-[#881337]"
              />
              <button
                type="button"
                onClick={() => handleRemoveRow(index)}
                aria-label={`Remove competitor ${index + 1}`}
                className="p-2 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors self-end sm:self-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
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
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#881337] hover:bg-[#6D0E2B] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {saveLoading ? 'Saving…' : 'Save watchlist'}
        </button>
      </div>
    </form>
  );
}
