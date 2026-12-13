import fs from 'fs';
import path from 'path';
import { get, put } from '@vercel/blob';
import type {
  BrandProfile,
  CheckSnapshot,
  Competitor,
  DigestReport,
  PriceChange,
  WorkspaceState,
} from '../src/types.ts';
import { buildDemoWorkspace } from './demoData.ts';

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_VERSION = 2;
const BLOB_PATH = 'rivalwatch/workspace.json';

function getDataPaths(): { dataDir: string; dataFile: string } {
  const override = process.env.RIVALWATCH_DATA_DIR?.trim();
  const dataDir = override ? path.resolve(override) : DEFAULT_DATA_DIR;
  return {
    dataDir,
    dataFile: path.join(dataDir, 'rivalwatch.json'),
  };
}

// Vercel's filesystem is read-only and ephemeral. Prefer a private Blob store,
// fall back to per-instance memory when no Blob token is configured.
const IS_SERVERLESS = Boolean(process.env.VERCEL);
const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN?.trim();
const USE_BLOB = Boolean(BLOB_TOKEN);

let memoryStore: PersistedData | null = null;
let lock: Promise<unknown> = Promise.resolve();

interface PersistedData {
  version: number;
  demoMode: boolean;
  dailyScrapeDate: string;
  dailyLiveScrapeCount: number;
  dailyDigestDate: string;
  dailyDigestCount: number;
  lastAutomaticCheckAt: string | null;
  live: WorkspaceState;
  demo: WorkspaceState | null;
}

interface WorkspaceModeOptions {
  demo?: boolean;
}

function currentUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function createDefaultLiveWorkspace(): WorkspaceState {
  return {
    profile: {
      name: 'My Fashion Brand',
    },
    competitors: [
      {
        id: 'comp-bareeze',
        name: 'Bareeze',
        url: 'https://www.bareeze.com/sale',
        lastCheckedAt: null,
        lastError: null,
        changeCount: 0,
      },
      {
        id: 'comp-khaadi',
        name: 'Khaadi',
        url: 'https://pk.khaadi.com/sale',
        lastCheckedAt: null,
        lastError: null,
        changeCount: 0,
      },
    ],
    snapshots: [],
    changes: [],
    digest: null,
    isDemo: false,
  };
}

function createInitialStore(): PersistedData {
  return {
    version: STORE_VERSION,
    demoMode: false,
    dailyScrapeDate: currentUtcDate(),
    dailyLiveScrapeCount: 0,
    dailyDigestDate: currentUtcDate(),
    dailyDigestCount: 0,
    lastAutomaticCheckAt: null,
    live: createDefaultLiveWorkspace(),
    demo: null,
  };
}

function normalizeStore(parsed: Partial<PersistedData> | null | undefined): PersistedData {
  if (!parsed || parsed.version !== STORE_VERSION) {
    return createInitialStore();
  }

  const today = currentUtcDate();
  const sameDay = parsed.dailyScrapeDate === today;
  const count =
    sameDay &&
    typeof parsed.dailyLiveScrapeCount === 'number' &&
    Number.isFinite(parsed.dailyLiveScrapeCount) &&
    parsed.dailyLiveScrapeCount >= 0
      ? Math.floor(parsed.dailyLiveScrapeCount)
      : 0;
  const sameDigestDay = parsed.dailyDigestDate === today;
  const digestCount =
    sameDigestDay &&
    typeof parsed.dailyDigestCount === 'number' &&
    Number.isFinite(parsed.dailyDigestCount) &&
    parsed.dailyDigestCount >= 0
      ? Math.floor(parsed.dailyDigestCount)
      : 0;

  const hasNonPkrDemo = Boolean(
    parsed.demo?.snapshots?.some((snap) =>
      snap.products?.some((p) => p.currency && p.currency !== 'PKR')
    )
  );

  const lastAutomaticCheckAt =
    typeof parsed.lastAutomaticCheckAt === 'string' &&
    Number.isFinite(Date.parse(parsed.lastAutomaticCheckAt))
      ? parsed.lastAutomaticCheckAt
      : null;

  return {
    version: STORE_VERSION,
    demoMode: Boolean(parsed.demoMode),
    dailyScrapeDate: today,
    dailyLiveScrapeCount: count,
    dailyDigestDate: today,
    dailyDigestCount: digestCount,
    lastAutomaticCheckAt,
    live: parsed.live ?? createDefaultLiveWorkspace(),
    demo: hasNonPkrDemo ? buildDemoWorkspace() : (parsed.demo ?? null),
  };
}

function ensureDataDir(dataDir: string): void {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

async function readStoreFromBlob(): Promise<PersistedData> {
  const result = await get(BLOB_PATH, {
    access: 'private',
    useCache: false,
    token: BLOB_TOKEN,
  });

  if (!result) {
    const initial = createInitialStore();
    await writeStoreToBlob(initial);
    return initial;
  }

  const text = await new Response(result.stream).text();
  try {
    return normalizeStore(JSON.parse(text) as Partial<PersistedData>);
  } catch {
    const initial = createInitialStore();
    await writeStoreToBlob(initial);
    return initial;
  }
}

async function writeStoreToBlob(data: PersistedData): Promise<void> {
  await put(BLOB_PATH, JSON.stringify(data), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 60,
    token: BLOB_TOKEN,
  });
}

async function readStore(): Promise<PersistedData> {
  if (USE_BLOB) {
    return readStoreFromBlob();
  }

  if (IS_SERVERLESS) {
    if (!memoryStore) {
      memoryStore = createInitialStore();
    }
    return structuredClone(memoryStore);
  }

  const { dataDir, dataFile } = getDataPaths();
  ensureDataDir(dataDir);
  if (!fs.existsSync(dataFile)) {
    const initial = createInitialStore();
    fs.writeFileSync(dataFile, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }

  try {
    const raw = fs.readFileSync(dataFile, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedData>;
    if (parsed.version !== STORE_VERSION) {
      const resetStore = createInitialStore();
      fs.writeFileSync(dataFile, JSON.stringify(resetStore, null, 2), 'utf-8');
      return resetStore;
    }
    return normalizeStore(parsed);
  } catch {
    return createInitialStore();
  }
}

async function writeStore(data: PersistedData): Promise<void> {
  if (USE_BLOB) {
    await writeStoreToBlob(data);
    return;
  }

  if (IS_SERVERLESS) {
    memoryStore = structuredClone(data);
    return;
  }

  const { dataDir, dataFile } = getDataPaths();
  ensureDataDir(dataDir);
  fs.writeFileSync(dataFile, JSON.stringify(data, null, 2), 'utf-8');
}

function workspaceFromStore(
  store: PersistedData,
  demoOverride?: boolean
): WorkspaceState {
  const demoMode = demoOverride ?? store.demoMode;
  const target = demoMode ? (store.demo ?? buildDemoWorkspace()) : store.live;
  return {
    ...target,
    isDemo: demoMode,
    lastAutomaticCheckAt: store.lastAutomaticCheckAt,
  };
}

function activeFromStore(store: PersistedData): WorkspaceState {
  return workspaceFromStore(store, store.demoMode);
}

function withLock<T>(task: () => Promise<T>): Promise<T> {
  const result = lock.then(task, task);
  lock = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

export function getActiveWorkspace(): Promise<WorkspaceState> {
  return withLock(async () => {
    const store = await readStore();
    if (store.demoMode && !store.demo) {
      store.demo = buildDemoWorkspace();
      await writeStore(store);
    }
    return activeFromStore(store);
  });
}

export function getWorkspaceForMode(demo: boolean): Promise<WorkspaceState> {
  return withLock(async () => {
    const store = await readStore();
    if (demo && !store.demo) {
      store.demo = buildDemoWorkspace();
      await writeStore(store);
    }
    return workspaceFromStore(store, demo);
  });
}

export function setDemoMode(enabled: boolean): Promise<WorkspaceState> {
  return withLock(async () => {
    const store = await readStore();
    store.demoMode = enabled;
    if (enabled && !store.demo) {
      store.demo = buildDemoWorkspace();
    }
    await writeStore(store);
    return activeFromStore(store);
  });
}

export function resetDemoWorkspace(): Promise<WorkspaceState> {
  return withLock(async () => {
    const store = await readStore();
    store.demo = buildDemoWorkspace();
    await writeStore(store);
    return workspaceFromStore(store, true);
  });
}

export function tryConsumeDailyLiveScrapes(
  requestedCount: number,
  maxDailyScrapes: number
): Promise<{ allowed: boolean; used: number; limit: number; remaining: number }> {
  return withLock(async () => {
    const store = await readStore();
    const today = currentUtcDate();
    if (store.dailyScrapeDate !== today) {
      store.dailyScrapeDate = today;
      store.dailyLiveScrapeCount = 0;
    }

    const used = store.dailyLiveScrapeCount;
    if (used + requestedCount > maxDailyScrapes) {
      return {
        allowed: false,
        used,
        limit: maxDailyScrapes,
        remaining: Math.max(0, maxDailyScrapes - used),
      };
    }

    store.dailyLiveScrapeCount = used + requestedCount;
    await writeStore(store);
    return {
      allowed: true,
      used: store.dailyLiveScrapeCount,
      limit: maxDailyScrapes,
      remaining: Math.max(0, maxDailyScrapes - store.dailyLiveScrapeCount),
    };
  });
}

export function tryConsumeDailyLiveDigests(
  requestedCount: number,
  maxDailyDigests: number
): Promise<{ allowed: boolean; used: number; limit: number; remaining: number }> {
  return withLock(async () => {
    const store = await readStore();
    const today = currentUtcDate();
    if (store.dailyDigestDate !== today) {
      store.dailyDigestDate = today;
      store.dailyDigestCount = 0;
    }

    const used = store.dailyDigestCount;
    if (used + requestedCount > maxDailyDigests) {
      return {
        allowed: false,
        used,
        limit: maxDailyDigests,
        remaining: Math.max(0, maxDailyDigests - used),
      };
    }

    store.dailyDigestCount = used + requestedCount;
    await writeStore(store);
    return {
      allowed: true,
      used: store.dailyDigestCount,
      limit: maxDailyDigests,
      remaining: Math.max(0, maxDailyDigests - store.dailyDigestCount),
    };
  });
}

export function tryClaimAutomaticCheck(minIntervalMs: number): Promise<{
  allowed: boolean;
  lastAutomaticCheckAt: string | null;
  previousLastAutomaticCheckAt: string | null;
}> {
  return withLock(async () => {
    const store = await readStore();
    const previous = store.lastAutomaticCheckAt;
    const now = Date.now();

    if (previous) {
      const previousMs = Date.parse(previous);
      if (Number.isFinite(previousMs) && now - previousMs < minIntervalMs) {
        return {
          allowed: false,
          lastAutomaticCheckAt: previous,
          previousLastAutomaticCheckAt: previous,
        };
      }
    }

    const recentManualCheck = store.live.competitors.some((comp) => {
      if (!comp.lastCheckedAt) return false;
      const checkedMs = Date.parse(comp.lastCheckedAt);
      return Number.isFinite(checkedMs) && now - checkedMs < minIntervalMs;
    });
    if (recentManualCheck) {
      return {
        allowed: false,
        lastAutomaticCheckAt: previous,
        previousLastAutomaticCheckAt: previous,
      };
    }

    const claimedAt = new Date(now).toISOString();
    store.lastAutomaticCheckAt = claimedAt;
    await writeStore(store);
    return {
      allowed: true,
      lastAutomaticCheckAt: claimedAt,
      previousLastAutomaticCheckAt: previous,
    };
  });
}

export function releaseAutomaticCheckClaim(
  claimedAt: string,
  previousLastAutomaticCheckAt: string | null
): Promise<void> {
  return withLock(async () => {
    const store = await readStore();
    if (store.lastAutomaticCheckAt === claimedAt) {
      store.lastAutomaticCheckAt = previousLastAutomaticCheckAt;
      await writeStore(store);
    }
  });
}

export function updateWorkspaceSetup(
  profile: BrandProfile,
  competitorsInput: Array<{ id?: string; name: string; url: string }>,
  options?: WorkspaceModeOptions
): Promise<WorkspaceState> {
  return withLock(async () => {
    const store = await readStore();
    const demoMode = options?.demo ?? store.demoMode;
    const target = demoMode ? (store.demo ?? buildDemoWorkspace()) : store.live;

    const existingById = new Map(target.competitors.map((c) => [c.id, c]));
    const nextCompetitors: Competitor[] = competitorsInput.map((item, idx) => {
      const existing = item.id ? existingById.get(item.id) : undefined;
      const id = existing?.id || `comp-${Date.now()}-${idx}`;
      const compChanges = target.changes.filter(
        (c) => c.competitorId === id && !c.lowConfidence
      );
      return {
        id,
        name: item.name.trim(),
        url: item.url.trim(),
        lastCheckedAt: existing?.lastCheckedAt ?? null,
        lastError: existing?.lastError ?? null,
        unstableWarning: existing?.unstableWarning ?? null,
        changeCount: compChanges.length,
      };
    });

    const validIds = new Set(nextCompetitors.map((c) => c.id));
    target.profile = {
      name: profile.name.trim(),
    };
    target.competitors = nextCompetitors;
    target.snapshots = target.snapshots.filter((s) => validIds.has(s.competitorId));
    target.changes = target.changes.filter((c) => validIds.has(c.competitorId));

    if (demoMode) {
      store.demo = target;
    } else {
      store.live = target;
    }
    await writeStore(store);
    return workspaceFromStore(store, demoMode);
  });
}

export function appendCheckResults(
  updatedCompetitors: Competitor[],
  newSnapshots: CheckSnapshot[],
  newChanges: PriceChange[],
  digest: DigestReport | null,
  options?: WorkspaceModeOptions
): Promise<WorkspaceState> {
  return withLock(async () => {
    const store = await readStore();
    const demoMode = options?.demo ?? store.demoMode;
    const target = demoMode ? (store.demo ?? buildDemoWorkspace()) : store.live;

    target.snapshots = [...target.snapshots, ...newSnapshots].sort((a, b) =>
      a.capturedAt.localeCompare(b.capturedAt)
    );

    target.changes = [...newChanges, ...target.changes].sort((a, b) =>
      b.date.localeCompare(a.date)
    );

    target.competitors = updatedCompetitors.map((comp) => ({
      ...comp,
      changeCount: target.changes.filter(
        (c) => c.competitorId === comp.id && !c.lowConfidence
      ).length,
    }));

    if (digest) {
      target.digest = digest;
    }

    if (demoMode) {
      store.demo = target;
    } else {
      store.live = target;
    }
    await writeStore(store);
    return workspaceFromStore(store, demoMode);
  });
}

export function applyCompetitorCheckResult(
  input: {
    competitor: Competitor;
    snapshot?: CheckSnapshot | null;
    changes?: PriceChange[];
  },
  options?: WorkspaceModeOptions
): Promise<WorkspaceState> {
  return withLock(async () => {
    const store = await readStore();
    const demoMode = options?.demo ?? store.demoMode;
    const target = demoMode ? (store.demo ?? buildDemoWorkspace()) : store.live;

    target.competitors = target.competitors.map((comp) =>
      comp.id === input.competitor.id ? { ...input.competitor } : comp
    );

    if (input.snapshot) {
      target.snapshots = [...target.snapshots, input.snapshot].sort((a, b) =>
        a.capturedAt.localeCompare(b.capturedAt)
      );
    }

    if (input.changes && input.changes.length > 0) {
      target.changes = [...input.changes, ...target.changes].sort((a, b) =>
        b.date.localeCompare(a.date)
      );
    }

    target.competitors = target.competitors.map((comp) => ({
      ...comp,
      changeCount: target.changes.filter(
        (c) => c.competitorId === comp.id && !c.lowConfidence
      ).length,
    }));

    if (demoMode) {
      store.demo = target;
    } else {
      store.live = target;
    }
    await writeStore(store);
    return workspaceFromStore(store, demoMode);
  });
}

export function saveDigest(
  digest: DigestReport,
  options?: WorkspaceModeOptions
): Promise<WorkspaceState> {
  return withLock(async () => {
    const store = await readStore();
    const demoMode = options?.demo ?? store.demoMode;
    const target = demoMode ? (store.demo ?? buildDemoWorkspace()) : store.live;
    target.digest = digest;
    if (demoMode) {
      store.demo = target;
    } else {
      store.live = target;
    }
    await writeStore(store);
    return workspaceFromStore(store, demoMode);
  });
}

export function resetLiveData(): Promise<WorkspaceState> {
  return withLock(async () => {
    const store = await readStore();
    store.live.snapshots = [];
    store.live.changes = [];
    store.live.digest = null;
    store.live.competitors = store.live.competitors.map((comp) => ({
      ...comp,
      lastCheckedAt: null,
      lastError: null,
      unstableWarning: null,
      changeCount: 0,
    }));
    await writeStore(store);
    return activeFromStore(store);
  });
}
