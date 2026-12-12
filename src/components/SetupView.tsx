import { useEffect, useState, type FormEvent } from 'react';
import { Check, ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import type { CandidateSite, Competitor, RestaurantProfile } from '../types';
import { extractHostname } from '../utils/format';

interface EditableCompetitor {
  id?: string;
  name: string;
  url: string;
}

interface SetupViewProps {
  profile: RestaurantProfile;
  competitors: Competitor[];
  isDemo: boolean;
  onSaveSetup: (
    profile: RestaurantProfile,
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
  const [restaurantName, setRestaurantName] = useState(profile.name);
  const [city, setCity] = useState(profile.city);
  const [rows, setRows] = useState<EditableCompetitor[]>(() =>
    competitors.length > 0
      ? competitors.map((c) => ({ id: c.id, name: c.name, url: c.url }))
      : [{ name: '', url: '' }]
  );

  const [saveLoading, setSaveLoading] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  // Olostep Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<CandidateSite[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    setRestaurantName(profile.name);
    setCity(profile.city);
    setRows(
      competitors.length > 0
        ? competitors.map((c) => ({ id: c.id, name: c.name, url: c.url }))
        : [{ name: '', url: '' }]
    );
    setSaveError(null);
    setSaveSuccess(null);
  }, [profile.name, profile.city, competitors]);

  const filledRowsCount = rows.filter((r) => r.name.trim() || r.url.trim()).length;

  const handleAddRow = () => {
    if (rows.length >= 5) return;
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

  const handleSearchCompetitors = async (e: FormEvent) => {
    e.preventDefault();
    setSearchError(null);

    const query = searchQuery.trim();
    if (!query) {
      setSearchError('Enter a search query, such as "pizza places in Gulberg Lahore".');
      return;
    }

    setSearchLoading(true);
    try {
      const res = await fetch('/api/search-competitors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not search competitors.');
      }
      setSearchResults(data.results || []);
      if ((data.results || []).length === 0) {
        setSearchError('No candidate sites returned. Try a broader city or cuisine query.');
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearchLoading(false);
    }
  };

  const isUrlAlreadyAdded = (candidateUrl: string) => {
    const clean = candidateUrl.trim().toLowerCase();
    return rows.some((r) => r.url.trim().toLowerCase() === clean);
  };

  const handleAddCandidate = (site: CandidateSite) => {
    if (isUrlAlreadyAdded(site.url)) return;

    const cleanTitle = site.title.split(/[|\-–]/)[0]?.trim() || extractHostname(site.url);

    setRows((prev) => {
      const emptyIndex = prev.findIndex((r) => !r.name.trim() && !r.url.trim());
      if (emptyIndex !== -1) {
        return prev.map((r, idx) =>
          idx === emptyIndex ? { name: cleanTitle, url: site.url } : r
        );
      }
      if (prev.length >= 5) return prev;
      return [...prev, { name: cleanTitle, url: site.url }];
    });
    setSaveSuccess(null);
    setSaveError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(null);

    const nonEmptyRows = rows.filter((r) => r.name.trim() || r.url.trim());
    if (!restaurantName.trim()) {
      setSaveError('Please enter your restaurant name.');
      return;
    }
    if (!city.trim()) {
      setSaveError('Please enter your city or neighborhood.');
      return;
    }
    if (nonEmptyRows.length === 0) {
      setSaveError('Add at least 1 competitor menu URL (3–5 recommended).');
      return;
    }

    setSaveLoading(true);
    try {
      await onSaveSetup(
        { name: restaurantName.trim(), city: city.trim() },
        nonEmptyRows
      );
      setSaveSuccess('Setup saved. Head to Dashboard or click Check now to scrape menus.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save setup.');
    } finally {
      setSaveLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Restaurant Profile & Competitor URLs */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-6"
      >
        <div className="border-b border-stone-100 pb-4">
          <h2 className="font-display text-lg font-semibold text-stone-900">
            Restaurant &amp; Competitor Setup
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            Add your restaurant details and 3–5 competitor menu or deals URLs to monitor daily.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="owner-restaurant-name"
              className="block text-xs font-semibold text-stone-700 mb-1.5"
            >
              Your restaurant name
            </label>
            <input
              id="owner-restaurant-name"
              type="text"
              value={restaurantName}
              onChange={(e) => setRestaurantName(e.target.value)}
              placeholder="e.g. Hearth & Crust"
              className="w-full px-3.5 py-2 text-sm bg-white border border-stone-200 rounded-lg text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#E85D04]/25 focus:border-[#E85D04]"
            />
          </div>

          <div>
            <label
              htmlFor="owner-restaurant-city"
              className="block text-xs font-semibold text-stone-700 mb-1.5"
            >
              City / neighborhood
            </label>
            <input
              id="owner-restaurant-city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Gulberg, Lahore"
              className="w-full px-3.5 py-2 text-sm bg-white border border-stone-200 rounded-lg text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#E85D04]/25 focus:border-[#E85D04]"
            />
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-stone-900">
                Competitor menu URLs
              </h3>
              <p className="text-xs text-stone-500 tabular-nums">
                {filledRowsCount} of 5 competitors configured
              </p>
            </div>

            <button
              type="button"
              onClick={handleAddRow}
              disabled={rows.length >= 5}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add competitor</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {rows.map((row, index) => (
              <div
                key={row.id || `row-${index}`}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-3 rounded-lg bg-stone-50 border border-stone-200/80"
              >
                <input
                  type="text"
                  value={row.name}
                  onChange={(e) => handleUpdateRow(index, 'name', e.target.value)}
                  placeholder="Competitor name"
                  aria-label={`Competitor ${index + 1} name`}
                  className="sm:w-44 px-3 py-1.5 text-sm bg-white border border-stone-200 rounded-md text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#E85D04]/25 focus:border-[#E85D04]"
                />
                <input
                  type="url"
                  value={row.url}
                  onChange={(e) => handleUpdateRow(index, 'url', e.target.value)}
                  placeholder="https://competitor.com/menu"
                  aria-label={`Competitor ${index + 1} menu URL`}
                  className="flex-1 px-3 py-1.5 text-sm bg-white border border-stone-200 rounded-md text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#E85D04]/25 focus:border-[#E85D04]"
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

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100">
          <span className="text-xs text-stone-500">
            {isDemo
              ? 'Editing Demo Mode list (your live workspace stays separate).'
              : 'Saved to local workspace storage.'}
          </span>

          <button
            type="submit"
            disabled={saveLoading}
            className="px-4 py-2 text-sm font-semibold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {saveLoading ? 'Saving…' : 'Save setup'}
          </button>
        </div>
      </form>

      {/* Right Column: Find Competitors (Olostep Search) */}
      <aside className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 space-y-5">
        <div className="border-b border-stone-100 pb-4">
          <h2 className="font-display text-lg font-semibold text-stone-900">
            Find Competitors
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            Search the web for nearby rivals and add their menu pages with one click.
          </p>
        </div>

        <form onSubmit={handleSearchCompetitors} className="space-y-2.5">
          <label
            htmlFor="competitor-search-input"
            className="block text-xs font-semibold text-stone-700"
          >
            Search by cuisine &amp; neighborhood
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="competitor-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="pizza places in Gulberg Lahore"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-200 rounded-lg text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#E85D04]/25 focus:border-[#E85D04]"
              />
            </div>
            <button
              type="submit"
              disabled={searchLoading}
              className="px-3.5 py-2 text-sm font-semibold text-white bg-[#E85D04] hover:bg-[#D14F00] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {searchLoading ? 'Searching…' : 'Find competitors'}
            </button>
          </div>
        </form>

        {searchError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
          >
            {searchError}
          </div>
        )}

        <div className="space-y-2.5">
          {searchResults.length === 0 && !searchLoading && !searchError && (
            <div className="p-4 rounded-lg bg-stone-50 border border-stone-200/70 text-xs text-stone-600 leading-relaxed">
              Try searching for <span className="font-medium text-stone-800">“burger joints in DHA Lahore menu”</span> or{' '}
              <span className="font-medium text-stone-800">“pizza places in Gulberg Lahore”</span> to discover competitor websites via Olostep Search.
            </div>
          )}

          {searchResults.map((site) => {
            const added = isUrlAlreadyAdded(site.url);
            const atLimit = rows.length >= 5 && rows.every((r) => r.name.trim() || r.url.trim());

            return (
              <div
                key={site.url}
                className="p-3.5 rounded-lg border border-stone-200 bg-white flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-stone-900 truncate">
                    {site.title}
                  </p>
                  <a
                    href={site.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-[#E85D04] mt-0.5 max-w-full"
                  >
                    <span className="truncate">{extractHostname(site.url)}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                  {site.description && (
                    <p className="text-xs text-stone-600 mt-1.5 line-clamp-2 leading-relaxed">
                      {site.description}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleAddCandidate(site)}
                  disabled={added || atLimit}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    added
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                      : 'bg-stone-100 hover:bg-[#E85D04] hover:text-white text-stone-800 disabled:opacity-45 disabled:cursor-not-allowed'
                  }`}
                >
                  {added ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Added</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
