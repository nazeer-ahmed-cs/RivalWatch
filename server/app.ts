import crypto from 'crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import type {
  CheckNowResponse,
  CheckSnapshot,
  Competitor,
  ProductItem,
  SourceTestResult,
  WorkspaceState,
} from '../src/types.ts';
import {
  UNSTABLE_SOURCE_WARNING,
  diffSnapshots,
  isUnstableCheck,
} from './diffEngine.ts';
import { buildDemoDigestSummary, generateDigestFromChanges } from './gemini.ts';
import { scrapeProductsWithOlostep, type ScrapeProgressPhase } from './olostep.ts';
import { IpRateLimiter } from './rateLimit.ts';
import {
  appendCheckResults,
  applyCompetitorCheckResult,
  getWorkspaceForMode,
  releaseAutomaticCheckClaim,
  resetDemoWorkspace,
  resetLiveData,
  saveDigest,
  tryClaimAutomaticCheck,
  tryConsumeDailyLiveDigests,
  tryConsumeDailyLiveScrapes,
  updateWorkspaceSetup,
} from './store.ts';
import { sanitizePlainText, stripControlChars, validatePublicHttpsUrl } from './urlGuard.ts';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const TEN_MINUTES_MS = 10 * 60 * 1000;
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const scrapeIpLimiter = new IpRateLimiter(5, TEN_MINUTES_MS);
const digestIpLimiter = new IpRateLimiter(10, TEN_MINUTES_MS);

const IS_PROD_CSP =
  process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

const IS_VERCEL_PRODUCTION =
  Boolean(process.env.VERCEL) &&
  process.env.NODE_ENV === 'production' &&
  (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === 'production');

const CSP_HEADER = [
  "default-src 'self'",
  IS_PROD_CSP ? "script-src 'self'" : "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' https: data:",
  IS_PROD_CSP ? "connect-src 'self'" : "connect-src 'self' ws: wss:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  IS_VERCEL_PRODUCTION
    ? "frame-ancestors 'none'"
    : "frame-ancestors 'self' https://aistudio.google.com https://*.google.com",
].join('; ');

function getMaxDailyScrapes(): number {
  const raw = process.env.MAX_DAILY_SCRAPES?.trim();
  if (!raw) return 100;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return 100;
  return Math.min(Math.floor(parsed), 5_000);
}

function getMaxDailyDigests(): number {
  const raw = process.env.MAX_DAILY_DIGESTS?.trim();
  if (!raw) return 50;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return 50;
  return Math.min(Math.floor(parsed), 1_000);
}

function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
}

function getConfiguredPasscode(): string | null {
  const value = process.env.ADMIN_PASSCODE?.trim();
  return value ? value : null;
}

function isCronSecretConfigured(): boolean {
  return Boolean(process.env.CRON_SECRET);
}

function isValidCronAuthorization(header: string | undefined): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const providedHash = crypto.createHash('sha256').update(header).digest();
  const expectedHash = crypto
    .createHash('sha256')
    .update(`Bearer ${secret}`)
    .digest();
  return crypto.timingSafeEqual(providedHash, expectedHash);
}

function isValidAdminPasscode(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const providedHash = crypto.createHash('sha256').update(provided).digest();
  const expectedHash = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(providedHash, expectedHash);
}

function extractPasscodeFromRequest(req: Request): string | undefined {
  const headerPasscode = req.header('x-admin-passcode')?.trim();
  if (headerPasscode) return headerPasscode;

  const authHeader = req.header('authorization')?.trim();
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return undefined;
}

function requireLiveAdminPasscode(
  req: Request,
  res: Response,
  action: string
): boolean {
  const configuredPasscode = getConfiguredPasscode();
  if (!configuredPasscode) {
    return true;
  }

  const provided = extractPasscodeFromRequest(req);
  if (!isValidAdminPasscode(provided, configuredPasscode)) {
    res.status(401).json({
      error: `Passcode required for live ${action}.`,
      passcodeRequired: true,
    });
    return false;
  }
  return true;
}

const DEMO_COOKIE = 'rivalwatch_demo';

function isDemoRequest(req: Request): boolean {
  const cookie = req.header('cookie');
  if (!cookie) return false;
  return cookie.split(';').some((entry) => {
    const [name, ...valueParts] = entry.trim().split('=');
    return name === DEMO_COOKIE && valueParts.join('=') === '1';
  });
}

function setDemoCookie(res: Response): void {
  res.cookie(DEMO_COOKIE, '1', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProductionRuntime(),
    path: '/',
  });
}

function clearDemoCookie(res: Response): void {
  res.clearCookie(DEMO_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProductionRuntime(),
    path: '/',
  });
}

function withWorkspaceMeta(workspace: WorkspaceState): WorkspaceState {
  return {
    ...workspace,
    adminPasscodeRequired: Boolean(getConfiguredPasscode()),
    cronSecretConfigured: isCronSecretConfigured(),
  };
}

type CheckResult = CheckNowResponse['results'][number];

const SAFE_SCRAPE_ERRORS = new Set([
  'No usable product records were found for this competitor.',
  'Timed out, try again.',
  'Scrape service is not configured on the server.',
  'Could not save check results.',
]);

function toSafeScrapeError(reason: unknown): string {
  if (reason instanceof Error && SAFE_SCRAPE_ERRORS.has(reason.message)) {
    return reason.message;
  }
  return 'Scrape failed for this competitor.';
}

interface DailyCheckSummary {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  competitorsChecked: number;
  changesFound: number;
  errors: number;
  digestGenerated: boolean;
  lastAutomaticCheckAt?: string | null;
}

async function runDailyAutomaticCheck(): Promise<DailyCheckSummary> {
  const workspace = await getWorkspaceForMode(false);
  if (workspace.competitors.length === 0) {
    return {
      ok: true,
      competitorsChecked: 0,
      changesFound: 0,
      errors: 0,
      digestGenerated: false,
    };
  }

  const maxDailyScrapes = getMaxDailyScrapes();
  const dailyCap = await tryConsumeDailyLiveScrapes(
    workspace.competitors.length,
    maxDailyScrapes
  );
  if (!dailyCap.allowed) {
    return {
      ok: true,
      skipped: true,
      reason: 'daily-scrape-cap',
      competitorsChecked: 0,
      changesFound: 0,
      errors: 0,
      digestGenerated: false,
    };
  }

  const checkStartedAt = new Date().toISOString();
  const resultsById = new Map<string, CheckResult>();

  const tasks = workspace.competitors.map((comp, idx) =>
    (async (): Promise<CheckResult> => {
      try {
        const { products } = await scrapeProductsWithOlostep(comp.url);
        const checkTimestamp = new Date().toISOString();
        const nextSnapshot: CheckSnapshot = {
          id: `${comp.id}-${Date.now()}-${idx}`,
          competitorId: comp.id,
          competitorName: comp.name,
          date: checkTimestamp.slice(0, 10),
          capturedAt: checkTimestamp,
          products,
        };

        const previousSnapshot = workspace.snapshots
          .filter((s) => s.competitorId === comp.id)
          .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))[0];

        const unstable = isUnstableCheck(previousSnapshot, nextSnapshot);
        const rawChanges = diffSnapshots(previousSnapshot, nextSnapshot);
        const detectedChanges = unstable
          ? rawChanges.map((c) => ({ ...c, lowConfidence: true }))
          : rawChanges;

        try {
          await applyCompetitorCheckResult(
            {
              competitor: {
                ...comp,
                lastCheckedAt: checkTimestamp,
                lastError: null,
                unstableWarning: unstable ? UNSTABLE_SOURCE_WARNING : null,
              },
              snapshot: nextSnapshot,
              changes: detectedChanges,
            },
            { demo: false }
          );
        } catch {
          throw new Error('Could not save check results.');
        }

        const result: CheckResult = {
          competitorId: comp.id,
          competitorName: comp.name,
          ok: true,
          productsExtracted: nextSnapshot.products.length,
          changesDetected: unstable ? 0 : detectedChanges.length,
          unstable,
        };
        resultsById.set(comp.id, result);
        return result;
      } catch (err) {
        const error = toSafeScrapeError(err);
        try {
          await applyCompetitorCheckResult(
            {
              competitor: {
                ...comp,
                lastCheckedAt: checkStartedAt,
                lastError: error,
              },
            },
            { demo: false }
          );
        } catch {
          // Keep the summary even if persistence is unavailable.
        }

        const result: CheckResult = {
          competitorId: comp.id,
          competitorName: comp.name,
          ok: false,
          productsExtracted: 0,
          changesDetected: 0,
          error,
        };
        resultsById.set(comp.id, result);
        return result;
      }
    })()
  );

  await Promise.allSettled(tasks);

  const results: CheckResult[] = workspace.competitors.map(
    (comp) =>
      resultsById.get(comp.id) ?? {
        competitorId: comp.id,
        competitorName: comp.name,
        ok: false,
        productsExtracted: 0,
        changesDetected: 0,
        error: 'Scrape failed for this competitor.',
      }
  );

  let digestGenerated = false;
  const updatedWorkspace = await getWorkspaceForMode(false);
  const highConfidenceChanges = updatedWorkspace.changes.filter((c) => !c.lowConfidence);
  const latestDate = highConfidenceChanges[0]?.date.slice(0, 10);
  const relevantChanges = latestDate
    ? highConfidenceChanges.filter((c) => c.date.slice(0, 10) === latestDate)
    : highConfidenceChanges;

  const maxDailyDigests = getMaxDailyDigests();
  const digestCap = await tryConsumeDailyLiveDigests(1, maxDailyDigests);
  if (digestCap.allowed) {
    const summary = await generateDigestFromChanges(
      updatedWorkspace.profile,
      relevantChanges
    );
    await saveDigest(
      {
        summary,
        generatedAt: new Date().toISOString(),
        changeCount: relevantChanges.length,
      },
      { demo: false }
    );
    digestGenerated = true;
  }

  return {
    ok: true,
    competitorsChecked: results.length,
    changesFound: results.reduce((sum, result) => sum + result.changesDetected, 0),
    errors: results.filter((result) => !result.ok).length,
    digestGenerated,
  };
}

function writeScrapeEvent(
  res: Response,
  event:
    | { type: 'queued'; competitorIds: string[] }
    | { type: 'progress'; competitorId: string; phase: ScrapeProgressPhase }
    | { type: 'competitor'; result: CheckResult; workspace: WorkspaceState }
    | { type: 'done'; workspace: WorkspaceState; results: CheckResult[] }
    | { type: 'error'; error: string }
): void {
  if (res.writableEnded || res.destroyed) return;
  try {
    res.write(`${JSON.stringify(event)}\n`);
  } catch {
    // The client may have disconnected; the scrape results are still persisted.
  }
}

function buildSourceTestResult(url: string, products: ProductItem[]): SourceTestResult {
  const productsFound = products.length;
  const productsWithPrice = products.filter(
    (p) => p.currentPrice !== null && Number.isFinite(p.currentPrice)
  ).length;

  const currencyCounts = new Map<string, number>();
  let discountedCount = 0;
  for (const product of products) {
    if (product.currency) {
      const code = product.currency.trim().toUpperCase();
      if (code) {
        currencyCounts.set(code, (currencyCounts.get(code) ?? 0) + 1);
      }
    }
    const isDiscounted =
      (product.discountPercent !== null && product.discountPercent > 0) ||
      (product.originalPrice !== null &&
        product.currentPrice !== null &&
        product.originalPrice > product.currentPrice);
    if (isDiscounted) {
      discountedCount += 1;
    }
  }

  let detectedCurrency: string | null = null;
  let topCount = 0;
  for (const [code, count] of currencyCounts.entries()) {
    if (count > topCount) {
      topCount = count;
      detectedCurrency = code;
    }
  }

  const verdict: SourceTestResult['verdict'] =
    productsWithPrice === 0
      ? 'no_prices'
      : productsWithPrice >= 8
        ? 'good'
        : 'partial';

  const samples = products.slice(0, 3).map((p) => ({
    name: p.name,
    currentPrice: p.currentPrice,
    currency: p.currency,
    productUrl: p.productUrl,
  }));

  return {
    url,
    productsFound,
    productsWithPrice,
    detectedCurrency,
    discountedCount,
    verdict,
    samples,
  };
}

function getClientIp(req: Request): string {
  const forwarded = req.header('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function isSameOriginApiRequest(req: Request): boolean {
  const fetchSite = req.header('sec-fetch-site')?.trim().toLowerCase();
  if (fetchSite === 'cross-site') {
    return false;
  }

  const origin = req.header('origin')?.trim();
  if (!origin) {
    return true;
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  const allowedOrigins = new Set<string>();
  const host = (req.header('x-forwarded-host') || req.header('host') || '').split(',')[0]?.trim();
  if (host) {
    allowedOrigins.add(`http://${host.toLowerCase()}`);
    allowedOrigins.add(`https://${host.toLowerCase()}`);
  }

  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      allowedOrigins.add(new URL(appUrl).origin.toLowerCase());
    } catch {
      // Ignore invalid APP_URL
    }
  }

  return allowedOrigins.has(parsedOrigin.origin.toLowerCase());
}

// Security headers on all responses
app.use((_req, res, next) => {
  res.setHeader('Content-Security-Policy', CSP_HEADER);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (IS_VERCEL_PRODUCTION) {
    res.setHeader('X-Frame-Options', 'DENY');
  }
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  next();
});

// API origin guard, CORS block, and minimal audit logging
app.use('/api', (req, res, next) => {
  const startedAt = Date.now();
  res.locals.logCompetitor = undefined;

  res.on('finish', () => {
    const entry = {
      route: (req.originalUrl || req.path).split('?')[0],
      status: res.statusCode,
      durationMs: Date.now() - startedAt,
      competitor: typeof res.locals.logCompetitor === 'string' ? res.locals.logCompetitor : undefined,
    };
    console.log(JSON.stringify(entry));
  });

  if (req.method === 'OPTIONS') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  if (!isSameOriginApiRequest(req)) {
    res.status(403).json({ error: 'Cross-origin API requests are not allowed.' });
    return;
  }

  next();
});

app.use(express.json({ limit: '20kb' }));

const DemoModeSchema = z
  .object({
    enabled: z.boolean().optional(),
    reset: z.boolean().optional(),
  })
  .strict();

const UidSchema = z
  .string()
  .trim()
  .min(1, 'uid cannot be empty.')
  .max(64, 'uid must be 64 characters or fewer.')
  .regex(/^[A-Za-z0-9_-]+$/, 'uid may only contain letters, digits, hyphens, and underscores.');

const SetupCompetitorSchema = z
  .object({
    id: z.string().trim().min(1).max(100).optional(),
    uid: UidSchema.optional(),
    name: z
      .string()
      .refine((v) => !/[\x00-\x1F\x7F]/.test(v), 'Competitor name contains invalid characters.')
      .transform((v) => sanitizePlainText(v, 60))
      .refine((v) => v.length >= 1, 'Each competitor needs a brand name.')
      .refine((v) => v.length <= 60, 'Competitor name must be 60 characters or fewer.'),
    url: z
      .string()
      .transform((v) => stripControlChars(v).trim())
      .refine((v) => v.length >= 1, 'Each competitor needs an https:// URL.')
      .refine((v) => v.length < 300, 'Competitor URL must be under 300 characters.'),
    presetDomain: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .regex(/^[A-Za-z0-9.-]+$/, 'Preset domain contains invalid characters.')
      .optional(),
  })
  .strict();

const SetupSchema = z
  .object({
    uid: UidSchema.optional(),
    profile: z
      .object({
        name: z
          .string()
          .refine((v) => !/[\x00-\x1F\x7F]/.test(v), 'Brand name contains invalid characters.')
          .transform((v) => sanitizePlainText(v, 60))
          .refine((v) => v.length >= 1, 'Please enter your fashion brand name.')
          .refine((v) => v.length <= 60, 'Brand name must be 60 characters or fewer.'),
      })
      .strict(),
    competitors: z
      .array(SetupCompetitorSchema)
      .max(5, 'You can track up to 5 competitor URLs.'),
  })
  .strict();

const ScrapeSchema = z
  .object({
    competitorId: z.string().trim().min(1).max(100).optional(),
    mode: z.enum(['check', 'test']).optional(),
    url: z
      .string()
      .transform((v) => stripControlChars(v).trim())
      .refine((v) => v.length >= 1, 'URL cannot be empty.')
      .refine((v) => v.length < 300, 'Competitor URL must be under 300 characters.')
      .optional(),
    name: z
      .string()
      .refine((v) => !/[\x00-\x1F\x7F]/.test(v), 'Competitor name contains invalid characters.')
      .transform((v) => sanitizePlainText(v, 60))
      .optional(),
  })
  .strict();

const ResetLiveSchema = z.object({}).strict();

const DigestSchema = z.object({}).strict();

const asyncRoute =
  (handler: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
  };

function rejectNonMethod(allowedMethod: 'GET' | 'POST') {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== allowedMethod) {
      res.setHeader('Allow', allowedMethod);
      res.status(405).json({ error: `Method not allowed. Use ${allowedMethod}.` });
      return;
    }
    next();
  };
}

app.all('/api/workspace', rejectNonMethod('GET'));
app.get(
  '/api/workspace',
  asyncRoute(async (req, res) => {
    res.json(withWorkspaceMeta(await getWorkspaceForMode(isDemoRequest(req))));
  })
);

app.all('/api/demo-mode', rejectNonMethod('POST'));
app.post(
  '/api/demo-mode',
  asyncRoute(async (req, res) => {
    const parsed = DemoModeSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid demo mode request.' });
      return;
    }

    const enabled = Boolean(parsed.data.enabled);
    const reset = Boolean(parsed.data.reset);

    if (reset || enabled) {
      setDemoCookie(res);
      const workspace = reset
        ? await resetDemoWorkspace()
        : await getWorkspaceForMode(true);
      res.json(withWorkspaceMeta(workspace));
      return;
    }

    clearDemoCookie(res);
    res.json(withWorkspaceMeta(await getWorkspaceForMode(false)));
  })
);

app.all('/api/setup', rejectNonMethod('POST'));
app.post(
  '/api/setup',
  asyncRoute(async (req, res) => {
    const demo = isDemoRequest(req);
    if (!demo && !requireLiveAdminPasscode(req, res, 'setup changes')) {
      return;
    }

    const parsed = SetupSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      res.status(400).json({ error: firstIssue?.message || 'Invalid setup payload.' });
      return;
    }

    const validatedCompetitors: Array<{ id?: string; name: string; url: string }> = [];
    for (const item of parsed.data.competitors) {
      const urlCheck = validatePublicHttpsUrl(item.url);
      if (!urlCheck.valid) {
        res.status(400).json({ error: `${item.name}: ${urlCheck.error}` });
        return;
      }

      validatedCompetitors.push({
        id: item.id,
        name: item.name,
        url: urlCheck.url,
      });
    }

    const updated = await updateWorkspaceSetup(
      { name: parsed.data.profile.name },
      validatedCompetitors,
      { demo }
    );
    res.json(withWorkspaceMeta(updated));
  })
);

app.all('/api/scrape', rejectNonMethod('POST'));
app.post(
  '/api/scrape',
  asyncRoute(async (req, res) => {
    const parsed = ScrapeSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid scrape request.' });
      return;
    }

    const demo = isDemoRequest(req);
    const workspace = await getWorkspaceForMode(demo);
    const targetCompetitorId = parsed.data.competitorId ?? null;
    const isTestMode = parsed.data.mode === 'test';

    if (isTestMode) {
      if (workspace.isDemo) {
        const demoComp = targetCompetitorId
          ? workspace.competitors.find((c) => c.id === targetCompetitorId)
          : undefined;
        if (!demoComp) {
          res.status(400).json({
            error: 'Switch out of Demo Mode to test a live storefront URL.',
          });
          return;
        }
        const latestSnap = workspace.snapshots
          .filter((s) => s.competitorId === demoComp.id)
          .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))[0];
        res.locals.logCompetitor = `demo-test:${sanitizePlainText(demoComp.name, 60)}`;
        res.json({
          testResult: buildSourceTestResult(demoComp.url, latestSnap?.products ?? []),
        });
        return;
      }

      if (!requireLiveAdminPasscode(req, res, 'source tests')) {
        return;
      }

      const clientIp = getClientIp(req);
      const rateResult = scrapeIpLimiter.consume(clientIp);
      if (!rateResult.allowed) {
        res.setHeader('Retry-After', String(rateResult.retryAfterSeconds));
        res.status(429).json({
          error:
            'Too many live checks from your connection. Please wait a few minutes or switch to Demo Mode.',
        });
        return;
      }

      const savedComp = targetCompetitorId
        ? workspace.competitors.find((c) => c.id === targetCompetitorId)
        : undefined;
      const rawUrl = parsed.data.url ?? savedComp?.url;
      if (!rawUrl) {
        res.status(400).json({ error: 'Enter a valid https:// URL to test.' });
        return;
      }

      const urlCheck = validatePublicHttpsUrl(rawUrl);
      if (!urlCheck.valid) {
        res.status(400).json({ error: urlCheck.error });
        return;
      }

      res.locals.logCompetitor = `test:${sanitizePlainText(
        parsed.data.name || savedComp?.name || 'source',
        60
      )}`;

      const maxDailyScrapes = getMaxDailyScrapes();
      const dailyCap = await tryConsumeDailyLiveScrapes(1, maxDailyScrapes);
      if (!dailyCap.allowed) {
        res.status(429).json({
          error: `Daily live scrape limit reached (${dailyCap.limit} per day). Try again tomorrow or switch to Demo Mode.`,
        });
        return;
      }

      try {
        const { products } = await scrapeProductsWithOlostep(urlCheck.url);
        res.json({
          testResult: buildSourceTestResult(urlCheck.url, products),
        });
      } catch (err) {
        res.status(502).json({ error: toSafeScrapeError(err) });
      }
      return;
    }

    if (workspace.competitors.length === 0) {
      res.status(400).json({
        error: 'Add at least one competitor URL in Setup before running a check.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);

    // Demo mode stays strictly isolated from live scrapes, passcodes, rate limits, and Gemini/Olostep
    if (workspace.isDemo) {
      res.locals.logCompetitor = 'demo-workspace';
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
          productsExtracted: latestSnap?.products.length ?? 0,
          changesDetected: latestChanges.length,
        });
      }

      const latestDayChanges = workspace.changes.filter(
        (c) => c.date.slice(0, 10) === today
      );
      const changesForDigest =
        latestDayChanges.length > 0 ? latestDayChanges : workspace.changes;
      const summary = buildDemoDigestSummary(workspace.profile, changesForDigest);
      const nextDigest = {
        summary,
        generatedAt: nowIso,
        changeCount: changesForDigest.length,
      };

      const updated = await appendCheckResults(updatedCompetitors, [], [], nextDigest, {
        demo: true,
      });
      res.json({
        workspace: withWorkspaceMeta(updated),
        results,
      } satisfies CheckNowResponse);
      return;
    }

    // Live Mode protections
    if (!requireLiveAdminPasscode(req, res, 'checks')) {
      return;
    }

    const clientIp = getClientIp(req);
    const rateResult = scrapeIpLimiter.consume(clientIp);
    if (!rateResult.allowed) {
      res.setHeader('Retry-After', String(rateResult.retryAfterSeconds));
      res.status(429).json({
        error:
          'Too many live checks from your connection. Please wait a few minutes or switch to Demo Mode.',
      });
      return;
    }

    const competitorsToScrape = targetCompetitorId
      ? workspace.competitors.filter((c) => c.id === targetCompetitorId)
      : workspace.competitors;

    if (competitorsToScrape.length === 0) {
      res.status(404).json({ error: 'Competitor not found.' });
      return;
    }

    res.locals.logCompetitor = competitorsToScrape
      .map((c) => sanitizePlainText(c.name, 60))
      .join(', ');

    const maxDailyScrapes = getMaxDailyScrapes();
    const dailyCap = await tryConsumeDailyLiveScrapes(
      competitorsToScrape.length,
      maxDailyScrapes
    );
    if (!dailyCap.allowed) {
      res.status(429).json({
        error: `Daily live scrape limit reached (${dailyCap.limit} per day). Try again tomorrow or switch to Demo Mode.`,
      });
      return;
    }

    res.status(200);
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    writeScrapeEvent(res, {
      type: 'queued',
      competitorIds: competitorsToScrape.map((comp) => comp.id),
    });

    let lastWorkspace = workspace;
    const resultsById = new Map<string, CheckResult>();

    const tasks = competitorsToScrape.map((comp, idx) =>
      (async (): Promise<CheckResult> => {
        try {
          const { products } = await scrapeProductsWithOlostep(comp.url, {
            onProgress: (phase) => {
              writeScrapeEvent(res, {
                type: 'progress',
                competitorId: comp.id,
                phase,
              });
            },
          });

          const checkTimestamp = new Date().toISOString();
          const nextSnapshot: CheckSnapshot = {
            id: `${comp.id}-${Date.now()}-${idx}`,
            competitorId: comp.id,
            competitorName: comp.name,
            date: checkTimestamp.slice(0, 10),
            capturedAt: checkTimestamp,
            products,
          };

          const previousSnapshot = workspace.snapshots
            .filter((s) => s.competitorId === comp.id)
            .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))[0];

          const unstable = isUnstableCheck(previousSnapshot, nextSnapshot);
          const rawChanges = diffSnapshots(previousSnapshot, nextSnapshot);
          const detectedChanges = unstable
            ? rawChanges.map((c) => ({ ...c, lowConfidence: true }))
            : rawChanges;

          let saved = false;
          try {
            lastWorkspace = await applyCompetitorCheckResult(
              {
                competitor: {
                  ...comp,
                  lastCheckedAt: checkTimestamp,
                  lastError: null,
                  unstableWarning: unstable ? UNSTABLE_SOURCE_WARNING : null,
                },
                snapshot: nextSnapshot,
                changes: detectedChanges,
              },
              { demo: false }
            );
            saved = true;
          } catch {
            // Keep streaming; the final done event still carries the last good workspace.
          }
          if (!saved) {
            throw new Error('Could not save check results.');
          }

          const result: CheckResult = {
            competitorId: comp.id,
            competitorName: comp.name,
            ok: true,
            productsExtracted: nextSnapshot.products.length,
            changesDetected: unstable ? 0 : detectedChanges.length,
            unstable,
          };
          resultsById.set(comp.id, result);
          writeScrapeEvent(res, {
            type: 'competitor',
            result,
            workspace: withWorkspaceMeta(lastWorkspace),
          });
          return result;
        } catch (err) {
          const error = toSafeScrapeError(err);
          try {
            lastWorkspace = await applyCompetitorCheckResult(
              {
                competitor: {
                  ...comp,
                  lastCheckedAt: nowIso,
                  lastError: error,
                },
              },
              { demo: false }
            );
          } catch {
            // Keep streaming even if the persistence layer is unavailable.
          }

          const result: CheckResult = {
            competitorId: comp.id,
            competitorName: comp.name,
            ok: false,
            productsExtracted: 0,
            changesDetected: 0,
            error,
          };
          resultsById.set(comp.id, result);
          writeScrapeEvent(res, {
            type: 'competitor',
            result,
            workspace: withWorkspaceMeta(lastWorkspace),
          });
          return result;
        }
      })()
    );

    try {
      await Promise.allSettled(tasks);
      const results: CheckResult[] = competitorsToScrape.map(
        (comp) =>
          resultsById.get(comp.id) ?? {
            competitorId: comp.id,
            competitorName: comp.name,
            ok: false,
            productsExtracted: 0,
            changesDetected: 0,
            error: 'Scrape failed for this competitor.',
          }
      );
      writeScrapeEvent(res, {
        type: 'done',
        workspace: withWorkspaceMeta(lastWorkspace),
        results,
      });
    } catch {
      writeScrapeEvent(res, {
        type: 'error',
        error: 'Something went wrong. Please try again.',
      });
    } finally {
      res.end();
    }
  })
);

app.all('/api/digest', rejectNonMethod('POST'));
app.post(
  '/api/digest',
  asyncRoute(async (req, res) => {
    const parsed = DigestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid digest request.' });
      return;
    }

    const demo = isDemoRequest(req);
    const workspace = await getWorkspaceForMode(demo);
    const highConfidenceChanges = workspace.changes.filter((c) => !c.lowConfidence);
    const latestDate = highConfidenceChanges[0]?.date.slice(0, 10);
    const relevantChanges = latestDate
      ? highConfidenceChanges.filter((c) => c.date.slice(0, 10) === latestDate)
      : highConfidenceChanges;

    if (workspace.isDemo) {
      res.locals.logCompetitor = 'demo-workspace';
      const summary = buildDemoDigestSummary(workspace.profile, relevantChanges);
      const updated = await saveDigest(
        {
          summary,
          generatedAt: new Date().toISOString(),
          changeCount: relevantChanges.length,
        },
        { demo: true }
      );
      res.json({ workspace: withWorkspaceMeta(updated) });
      return;
    }

    if (!requireLiveAdminPasscode(req, res, 'digest generation')) {
      return;
    }

    const clientIp = getClientIp(req);
    const rateResult = digestIpLimiter.consume(clientIp);
    if (!rateResult.allowed) {
      res.setHeader('Retry-After', String(rateResult.retryAfterSeconds));
      res.status(429).json({
        error: 'Too many digest requests from your connection. Please wait a few minutes.',
      });
      return;
    }

    const maxDailyDigests = getMaxDailyDigests();
    const dailyCap = await tryConsumeDailyLiveDigests(1, maxDailyDigests);
    if (!dailyCap.allowed) {
      res.status(429).json({
        error: `Daily live digest limit reached (${dailyCap.limit} per day). Try again tomorrow or switch to Demo Mode.`,
      });
      return;
    }

    res.locals.logCompetitor = sanitizePlainText(workspace.profile.name || 'live-workspace', 60);

    try {
      const summary = await generateDigestFromChanges(workspace.profile, relevantChanges);
      const updated = await saveDigest(
        {
          summary,
          generatedAt: new Date().toISOString(),
          changeCount: relevantChanges.length,
        },
        { demo: false }
      );
      res.json({ workspace: withWorkspaceMeta(updated) });
    } catch (err) {
      const message =
        err instanceof Error && err.message === 'Digest service is not configured on the server.'
          ? err.message
          : 'Failed to generate digest.';
      res.status(502).json({ error: message });
    }
  })
);

app.all('/api/cron/daily-check', rejectNonMethod('GET'));
app.get(
  '/api/cron/daily-check',
  asyncRoute(async (req, res) => {
    if (!isValidCronAuthorization(req.header('authorization'))) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const claim = await tryClaimAutomaticCheck(SIX_HOURS_MS);
    if (!claim.allowed) {
      res.json({
        ok: true,
        skipped: true,
        reason: 'checked-recently',
        competitorsChecked: 0,
        changesFound: 0,
        errors: 0,
        digestGenerated: false,
        lastAutomaticCheckAt: claim.lastAutomaticCheckAt,
      } satisfies DailyCheckSummary);
      return;
    }

    const summary = await runDailyAutomaticCheck();
    if (summary.competitorsChecked === 0) {
      await releaseAutomaticCheckClaim(
        claim.lastAutomaticCheckAt as string,
        claim.previousLastAutomaticCheckAt
      );
      res.json({
        ...summary,
        lastAutomaticCheckAt: claim.previousLastAutomaticCheckAt,
      } satisfies DailyCheckSummary);
      return;
    }

    res.json({
      ...summary,
      lastAutomaticCheckAt: claim.lastAutomaticCheckAt,
    } satisfies DailyCheckSummary);
  })
);

app.all('/api/reset-live', rejectNonMethod('POST'));
app.post(
  '/api/reset-live',
  asyncRoute(async (req, res) => {
    const parsed = ResetLiveSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reset request.' });
      return;
    }

    if (!requireLiveAdminPasscode(req, res, 'data reset')) {
      return;
    }

    const clientIp = getClientIp(req);
    const rateResult = scrapeIpLimiter.consume(clientIp);
    if (!rateResult.allowed) {
      res.setHeader('Retry-After', String(rateResult.retryAfterSeconds));
      res.status(429).json({
        error:
          'Too many live checks from your connection. Please wait a few minutes or switch to Demo Mode.',
      });
      return;
    }

    res.locals.logCompetitor = 'reset-live';
    await resetLiveData();
    const updated = await getWorkspaceForMode(isDemoRequest(req));
    res.json({ workspace: withWorkspaceMeta(updated) });
  })
);

app.all('/api/send-digest', (_req, res) => {
  res.status(405).json({ error: 'Method not allowed.' });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (res.headersSent) {
    return;
  }
  if (err && typeof err === 'object' && 'type' in err && (err as { type?: unknown }).type === 'entity.too.large') {
    res.status(413).json({ error: 'Request body exceeds 20 KB limit.' });
    return;
  }
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }
  console.error('[server] Unexpected request error');
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

export default app;
