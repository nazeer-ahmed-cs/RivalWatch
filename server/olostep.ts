import type { CandidateSite } from '../src/types.ts';
import { validatePublicHttpUrl } from './urlGuard.ts';

const OLOSTEP_BASE = 'https://api.olostep.com/v1';

interface OlostepScrapeResponse {
  id?: string;
  url?: string;
  result?: {
    markdown_content?: string | null;
    markdown_hosted_url?: string | null;
    text_content?: string | null;
    page_metadata?: {
      status_code?: number;
      title?: string;
    };
  };
  message?: string;
  error?: string;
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
    throw new Error('OLOSTEP_API_KEY is not configured. Add it in Settings > Secrets to enable live scraping.');
  }
  return key;
}

export async function scrapeWithOlostep(targetUrl: string): Promise<{
  markdown: string;
  title?: string;
}> {
  const checked = validatePublicHttpUrl(targetUrl);
  if (!checked.valid) {
    throw new Error(checked.error);
  }

  const apiKey = getOlostepApiKey();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);

  try {
    const response = await fetch(`${OLOSTEP_BASE}/scrapes`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url_to_scrape: checked.url,
        formats: ['markdown'],
      }),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as OlostepScrapeResponse;

    if (!response.ok) {
      const detail = data.message || data.error || `HTTP ${response.status}`;
      throw new Error(`Olostep scrape failed (${detail})`);
    }

    let markdown = data.result?.markdown_content?.trim() || '';

    if (!markdown && data.result?.markdown_hosted_url) {
      const hostedCheck = validatePublicHttpUrl(data.result.markdown_hosted_url);
      if (hostedCheck.valid) {
        const hostedRes = await fetch(hostedCheck.url, { signal: controller.signal });
        if (hostedRes.ok) {
          markdown = (await hostedRes.text()).trim();
        }
      }
    }

    if (!markdown && data.result?.text_content) {
      markdown = data.result.text_content.trim();
    }

    if (!markdown) {
      throw new Error('The page returned empty content. Verify the menu URL loads publicly.');
    }

    return {
      markdown,
      title: data.result?.page_metadata?.title,
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Scrape request timed out after 45 seconds.');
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
