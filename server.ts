import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type { CheckNowResponse, Competitor, DailySnapshot, PriceChange } from './src/types.ts';
import { diffSnapshots } from './server/diffEngine.ts';
import { extractMenuFromMarkdown, generateDigestFromChanges } from './server/gemini.ts';
import { scrapeWithOlostep, searchCompetitorsWithOlostep } from './server/olostep.ts';
import {
  getActiveWorkspace,
  resetDemoWorkspace,
  saveDigest,
  saveWorkspaceCheckResults,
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

  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  // In Demo Mode, verify seeded demo rivals smoothly without failing on illustrative domains
  if (workspace.isDemo) {
    const results: CheckNowResponse['results'] = [];
    const updatedCompetitors: Competitor[] = [];

    for (const comp of workspace.competitors) {
      const latestSnap = workspace.snapshots
        .filter((s) => s.competitorId === comp.id)
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      const todayChanges = workspace.changes.filter(
        (c) => c.competitorId === comp.id && c.date === today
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
        changesDetected: todayChanges.length,
      });
    }

    let nextDigest = workspace.digest;
    let digestError: string | undefined;

    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') {
      try {
        const latestDayChanges = workspace.changes.filter((c) => c.date === today);
        const summary = await generateDigestFromChanges(
          workspace.profile,
          latestDayChanges.length > 0 ? latestDayChanges : workspace.changes
        );
        nextDigest = {
          summary,
          generatedAt: nowIso,
          changeCount: (latestDayChanges.length > 0 ? latestDayChanges : workspace.changes).length,
        };
      } catch (err) {
        digestError = err instanceof Error ? err.message : 'Could not refresh digest.';
      }
    }

    const updated = saveWorkspaceCheckResults(
      updatedCompetitors,
      [],
      new Map(),
      nextDigest
    );
    res.json({ workspace: updated, results, digestError } satisfies CheckNowResponse);
    return;
  }

  // Live scraping via Olostep + Gemini menu extraction
  const updatedCompetitors: Competitor[] = [];
  const newSnapshots: DailySnapshot[] = [];
  const newChangesByCompetitorDay = new Map<string, PriceChange[]>();
  const results: CheckNowResponse['results'] = [];

  for (const comp of workspace.competitors) {
    if (targetCompetitorId && comp.id !== targetCompetitorId) {
      updatedCompetitors.push(comp);
      continue;
    }

    try {
      const scraped = await scrapeWithOlostep(comp.url);
      const items = await extractMenuFromMarkdown(scraped.markdown, comp.name);

      if (items.length === 0) {
        throw new Error(
          'No menu items or prices could be found on this page. Try a direct menu or deals URL.'
        );
      }

      const nextSnapshot: DailySnapshot = {
        competitorId: comp.id,
        competitorName: comp.name,
        date: today,
        capturedAt: nowIso,
        items,
        sourceTitle: scraped.title,
      };

      // Find the most recent snapshot from an earlier day to diff against
      const previousSnapshot = workspace.snapshots
        .filter((s) => s.competitorId === comp.id && s.date < today)
        .sort((a, b) => b.date.localeCompare(a.date))[0];

      const detectedChanges = diffSnapshots(previousSnapshot, nextSnapshot);
      newSnapshots.push(nextSnapshot);
      newChangesByCompetitorDay.set(`${comp.id}::${today}`, detectedChanges);

      updatedCompetitors.push({
        ...comp,
        lastCheckedAt: nowIso,
        lastError: null,
      });

      results.push({
        competitorId: comp.id,
        competitorName: comp.name,
        ok: true,
        itemsExtracted: items.length,
        changesDetected: detectedChanges.length,
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to scrape competitor page.';
      updatedCompetitors.push({
        ...comp,
        lastCheckedAt: nowIso,
        lastError: errorMessage,
      });

      results.push({
        competitorId: comp.id,
        competitorName: comp.name,
        ok: false,
        itemsExtracted: 0,
        changesDetected: 0,
        error: errorMessage,
      });
    }
  }

  // Persist snapshots and changes first
  let updatedWorkspace = saveWorkspaceCheckResults(
    updatedCompetitors,
    newSnapshots,
    newChangesByCompetitorDay,
    null
  );

  // Generate Gemini digest if at least one competitor succeeded
  let digestError: string | undefined;
  const anySucceeded = results.some((r) => r.ok);

  if (anySucceeded) {
    try {
      const todaysChanges = updatedWorkspace.changes.filter((c) => c.date === today);
      const changesForDigest =
        todaysChanges.length > 0 ? todaysChanges : updatedWorkspace.changes.slice(0, 15);
      const summary = await generateDigestFromChanges(updatedWorkspace.profile, changesForDigest);
      updatedWorkspace = saveDigest({
        summary,
        generatedAt: new Date().toISOString(),
        changeCount: changesForDigest.length,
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
    const today = new Date().toISOString().slice(0, 10);
    const todaysChanges = workspace.changes.filter((c) => c.date === today);
    const relevantChanges = todaysChanges.length > 0 ? todaysChanges : workspace.changes;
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
