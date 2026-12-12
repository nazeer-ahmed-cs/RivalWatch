import type { CandidateSite, MenuItem } from '../src/types.ts';
import { validatePublicHttpUrl } from './urlGuard.ts';

const OLOSTEP_BASE = 'https://api.olostep.com/v1';

interface OlostepScrapeResponse {
  id?: string;
  url?: string;
  result?: {
    json_content?: string | Record<string, unknown> | null;
    json_hosted_url?: string | null;
    page_metadata?: {
      status_code?: number;
      title?: string;
    };
  };
  message?: string;
  error?: string;
}

interface OlostepExtractedPayload {
  items?: Array<{
    name?: unknown;
    price_rs?: unknown;
    category?: unknown;
  }>;
}

interface OlostepSearchResponse {
  id?: string;
  query?: string;
  result?: {
    links?: Array<{
      url?: string;
      title?: string;
      description?: string;
    }>;
  };
  message?: string;
  error?: string;
}

function getOlostepApiKey(): string {
  const key = process.env.OLOSTEP_API_KEY?.trim();
  if (!key || key === 'MY_OLOSTEP_API_KEY') {
    throw new Error(
      'OLOSTEP_API_KEY is not configured. Add it in Settings > Secrets to enable live scraping.'
    );
  }
  return key;
}

function parsePriceRs(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : null;
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/rs\.?|pkr|,/gi, '').trim();
    if (!cleaned) return null;
    const match = cleaned.match(/\d+(\.\d+)?/);
    if (!match) return null;
    const num = Number(match[0]);
    return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
  }
  return null;
}

function parseExtractedJsonContent(rawContent: string | Record<string, unknown>): MenuItem[] {
  let parsed: OlostepExtractedPayload;

  if (typeof rawContent === 'string') {
    const cleaned = rawContent
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    parsed = JSON.parse(cleaned) as OlostepExtractedPayload;
  } else {
    parsed = rawContent as OlostepExtractedPayload;
  }

  const rawItems = Array.isArray(parsed?.items) ? parsed.items : [];
  const seen = new Map<string, MenuItem>();

  for (const entry of rawItems) {
    const name = typeof entry?.name === 'string' ? entry.name.trim() : '';
    if (!name) continue;

    const category =
      typeof entry?.category === 'string' && entry.category.trim()
        ? entry.category.trim()
        : 'Menu';

    const price = parsePriceRs(entry?.price_rs);
    const normalizedKey = name
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!normalizedKey || seen.has(normalizedKey)) continue;

    seen.set(normalizedKey, {
      name,
      price,
      category,
    });
  }

  return Array.from(seen.values());
}

export async function scrapeMenuWithOlostep(targetUrl: string): Promise<{
  items: MenuItem[];
}> {
  const checked = validatePublicHttpUrl(targetUrl);
  if (!checked.valid) {
    throw new Error(checked.error);
  }

  const apiKey = getOlostepApiKey();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 50_000);

  try {
    const response = await fetch(`${OLOSTEP_BASE}/scrapes`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url_to_scrape: checked.url,
        formats: ['json'],
        wait_before_scraping: 3000,
        llm_extract: {
          prompt: 'Extract every menu item with its name, price in Rs, and category.',
        },
      }),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as OlostepScrapeResponse;

    if (!response.ok) {
      const detail = data.message || data.error || `HTTP ${response.status}`;
      throw new Error(`Olostep scrape failed (${detail})`);
    }

    let jsonContent = data.result?.json_content ?? null;

    if (!jsonContent && data.result?.json_hosted_url) {
      const hostedCheck = validatePublicHttpUrl(data.result.json_hosted_url);
      if (hostedCheck.valid) {
        const hostedRes = await fetch(hostedCheck.url, { signal: controller.signal });
        if (hostedRes.ok) {
          jsonContent = await hostedRes.text();
        }
      }
    }

    if (!jsonContent) {
      throw new Error(
        'Olostep returned no structured menu JSON for this page. Verify the URL points to a public menu.'
      );
    }

    let items: MenuItem[];
    try {
      items = parseExtractedJsonContent(jsonContent);
    } catch {
      throw new Error('Could not parse Olostep json_content into menu items.');
    }

    if (items.length === 0) {
      throw new Error(
        'No menu items were found on this page. Try a direct menu URL.'
      );
    }

    return { items };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Scrape request timed out after 50 seconds.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export async function searchCompetitorsWithOlostep(query: string): Promise<CandidateSite[]> {
  const trimmedQuery = query.trim();
  if (trimmedQuery.length < 3) {
    throw new Error('Enter at least 3 characters to search for competitors.');
  }

  const apiKey = getOlostepApiKey();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);

  try {
    const response = await fetch(`${OLOSTEP_BASE}/searches`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: trimmedQuery,
        limit: 8,
      }),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as OlostepSearchResponse;

    if (!response.ok) {
      const detail = data.message || data.error || `HTTP ${response.status}`;
      throw new Error(`Olostep search failed (${detail})`);
    }

    const rawLinks = data.result?.links ?? [];
    const results: CandidateSite[] = [];

    for (const link of rawLinks) {
      if (!link.url) continue;
      const checked = validatePublicHttpUrl(link.url);
      if (!checked.valid) continue;

      results.push({
        url: checked.url,
        title: (link.title || new URL(checked.url).hostname).trim(),
        description: (link.description || '').trim(),
      });
    }

    return results;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Search request timed out after 30 seconds.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
