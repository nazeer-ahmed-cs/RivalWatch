import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type { CheckNowResponse, CheckSnapshot, Competitor, PriceChange } from './src/types.ts';
import { diffSnapshots } from './server/diffEngine.ts';
import { generateDigestFromChanges } from './server/gemini.ts';
import { scrapeMenuWithOlostep, searchCompetitorsWithOlostep } from './server/olostep.ts';
import {
  appendCheckResults,
  getActiveWorkspace,
  resetDemoWorkspace,
  saveDigest,
  setDemoMode,
  updateWorkspaceSetup,
} from './server/store.ts';
import { validatePublicHttpUrl } from './server/urlGuard.ts';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

app.get('/api/workspace', (_req, res) => {
  res.json(getActiveWorkspace());
});

app.post('/api/demo-mode', (req, res) => {
  const enabled = Boolean(req.body?.enabled);
  const reset = Boolean(req.body?.reset);

  if (reset) {
    res.json(resetDemoWorkspace());
    return;
  }

  res.json(setDemoMode(enabled));
});

app.post('/api/setup', (req, res) => {
  const profileRaw = req.body?.profile;
  const competitorsRaw = req.body?.competitors;

  const name = typeof profileRaw?.name === 'string' ? profileRaw.name.trim() : '';
  const city = typeof profileRaw?.city === 'string' ? profileRaw.city.trim() : '';

  if (!name) {
    res.status(400).json({ error: 'Please enter your restaurant name.' });
    return;
  }
  if (!city) {
    res.status(400).json({ error: 'Please enter your city or neighborhood.' });
    return;
  }

  if (!Array.isArray(competitorsRaw)) {
    res.status(400).json({ error: 'Competitors list must be an array.' });
    return;
  }

  if (competitorsRaw.length > 5) {
    res.status(400).json({ error: 'You can track up to 5 competitors at a time.' });
    return;
  }

  const validatedCompetitors: Array<{ id?: string; name: string; url: string }> = [];
  for (const item of competitorsRaw) {
    const compName = typeof item?.name === 'string' ? item.name.trim() : '';
    const compUrl = typeof item?.url === 'string' ? item.url.trim() : '';

    if (!compName || !compUrl) {
      res.status(400).json({ error: 'Each competitor needs both a name and a menu URL.' });
      return;
    }

    const urlCheck = validatePublicHttpUrl(compUrl);
    if (!urlCheck.valid) {
      res.status(400).json({ error: `${compName}: ${urlCheck.error}` });
      return;
    }

    validatedCompetitors.push({
      id: typeof item?.id === 'string' ? item.id : undefined,
      name: compName,
      url: urlCheck.url,
    });
  }

  const updated = updateWorkspaceSetup({ name, city }, validatedCompetitors);
  res.json(updated);
});

app.post('/api/search-competitors', async (req, res) => {
  const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
  if (!query) {
    res.status(400).json({ error: 'Enter a search query like "pizza places in Gulberg Lahore".' });
    return;
  }

  try {
    const results = await searchCompetitorsWithOlostep(query);
    res.json({ results });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to search competitors.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/scrape', async (req, res) => {
  const workspace = getActiveWorkspace();
  const targetCompetitorId =
    typeof req.body?.competitorId === 'string' ? req.body.competitorId : null;

  if (workspace.competitors.length === 0) {
    res.status(400).json({ error: 'Add at least one competitor in Setup before checking.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);

  // Demo mode runs strictly on isolated demo data without mixing with live scrapes
  if (workspace.isDemo) {
    const results: CheckNowResponse['results'] = [];
    const updatedCompetitors: Competitor[] = [];

    for (const comp of workspace.competitors) {
      const latestSnap = workspace.snapshots
        .filter((s) => s.competitorId === comp.id)
        .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))[0];
      const latestChanges = workspace.changes.filter(
        (c) => c.competitorId === comp.id && c.date.slice(0, 10) === today
      );

      updatedCompetitors.push({
        ...comp,
        lastCheckedAt: nowIso,
        lastError: null,
      });

      results.push({
        competitorId: comp.id,
        competitorName: comp.name,
        ok: true,
        itemsExtracted: latestSnap?.items.length ?? 0,
        changesDetected: latestChanges.length,
      });
    }

    let nextDigest = workspace.digest;
    let digestError: string | undefined;

    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') {
      try {
        const latestDayChanges = workspace.changes.filter(
          (c) => c.date.slice(0, 10) === today
        );
        const changesForDigest =
          latestDayChanges.length > 0 ? latestDayChanges : workspace.changes;
        const summary = await generateDigestFromChanges(workspace.profile, changesForDigest);
        nextDigest = {
          summary,
          generatedAt: nowIso,
          changeCount: changesForDigest.length,
        };
      } catch (err) {
        digestError = err instanceof Error ? err.message : 'Could not refresh digest.';
      }
    }

    const updated = appendCheckResults(updatedCompetitors, [], [], nextDigest);
    res.json({ workspace: updated, results, digestError } satisfies CheckNowResponse);
    return;
  }

  // Live scraping: scrape target competitors in parallel
  const competitorsToScrape = targetCompetitorId
    ? workspace.competitors.filter((c) => c.id === targetCompetitorId)
    : workspace.competitors;

  const scrapeTasks = await Promise.allSettled(
    competitorsToScrape.map(async (comp) => {
      const { items } = await scrapeMenuWithOlostep(comp.url);
      return { comp, items };
    })
  );

  const outcomeById = new Map<
    string,
    | { ok: true; snapshot: CheckSnapshot; changes: PriceChange[] }
    | { ok: false; error: string }
  >();

  for (let idx = 0; idx < competitorsToScrape.length; idx++) {
    const comp = competitorsToScrape[idx];
    const settled = scrapeTasks[idx];

    if (settled.status === 'fulfilled') {
      const checkTimestamp = new Date().toISOString();
      const nextSnapshot: CheckSnapshot = {
        id: `${comp.id}-${Date.now()}-${idx}`,
        competitorId: comp.id,
        competitorName: comp.name,
        date: checkTimestamp.slice(0, 10),
        capturedAt: checkTimestamp,
        items: settled.value.items,
      };

      const previousSnapshot = workspace.snapshots
        .filter((s) => s.competitorId === comp.id)
        .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))[0];

      const detectedChanges = diffSnapshots(previousSnapshot, nextSnapshot);
      outcomeById.set(comp.id, {
        ok: true,
        snapshot: nextSnapshot,
        changes: detectedChanges,
      });
    } else {
      const reason = settled.reason;
      const errorMessage =
        reason instanceof Error ? reason.message : 'Failed to scrape competitor page.';
      outcomeById.set(comp.id, { ok: false, error: errorMessage });
    }
  }

  const updatedCompetitors: Competitor[] = [];
  const newSnapshots: CheckSnapshot[] = [];
  const newChanges: PriceChange[] = [];
  const results: CheckNowResponse['results'] = [];

  for (const comp of workspace.competitors) {
    const outcome = outcomeById.get(comp.id);
    if (!outcome) {
      updatedCompetitors.push(comp);
      continue;
    }

    if (outcome.ok) {
      newSnapshots.push(outcome.snapshot);
      newChanges.push(...outcome.changes);
      updatedCompetitors.push({
        ...comp,
        lastCheckedAt: outcome.snapshot.capturedAt,
        lastError: null,
      });
      results.push({
        competitorId: comp.id,
        competitorName: comp.name,
        ok: true,
        itemsExtracted: outcome.snapshot.items.length,
        changesDetected: outcome.changes.length,
      });
    } else {
      updatedCompetitors.push({
        ...comp,
        lastCheckedAt: nowIso,
        lastError: outcome.error,
      });
      results.push({
        competitorId: comp.id,
        competitorName: comp.name,
        ok: false,
        itemsExtracted: 0,
        changesDetected: 0,
        error: outcome.error,
      });
    }
  }

  let updatedWorkspace = appendCheckResults(
    updatedCompetitors,
    newSnapshots,
    newChanges,
    null
  );

  // Send only the newly detected changes from this check to Gemini for the digest
  let digestError: string | undefined;
  const anySucceeded = results.some((r) => r.ok);

  if (anySucceeded) {
    try {
      const summary = await generateDigestFromChanges(updatedWorkspace.profile, newChanges);
      updatedWorkspace = saveDigest({
        summary,
        generatedAt: new Date().toISOString(),
        changeCount: newChanges.length,
      });
    } catch (err) {
      digestError = err instanceof Error ? err.message : 'Failed to generate Gemini digest.';
    }
  }

  res.json({
    workspace: updatedWorkspace,
    results,
    digestError,
  } satisfies CheckNowResponse);
});

app.post('/api/digest', async (_req, res) => {
  const workspace = getActiveWorkspace();
  try {
    const latestDate = workspace.changes[0]?.date.slice(0, 10);
    const relevantChanges = latestDate
      ? workspace.changes.filter((c) => c.date.slice(0, 10) === latestDate)
      : workspace.changes;

    const summary = await generateDigestFromChanges(workspace.profile, relevantChanges);
    const updated = saveDigest({
      summary,
      generatedAt: new Date().toISOString(),
      changeCount: relevantChanges.length,
    });
    res.json({ workspace: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate digest.';
    res.status(502).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RivalWatch server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
