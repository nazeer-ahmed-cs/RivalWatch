import fs from 'fs';
import path from 'path';
import type {
  BrandProfile,
  CheckSnapshot,
  Competitor,
  DigestReport,
  PriceChange,
  WorkspaceState,
} from '../src/types.ts';
import { buildDemoWorkspace } from './demoData.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'rivalwatch.json');
const STORE_VERSION = 2;

// Vercel's filesystem is read-only and ephemeral, so keep state in memory there.
const IS_SERVERLESS = Boolean(process.env.VERCEL);
let memoryStore: PersistedData | null = null;

interface PersistedData {
  version: number;
  demoMode: boolean;
  live: WorkspaceState;
  demo: WorkspaceState | null;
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
        url: 'https://pk.khaadi.com/',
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

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readStore(): PersistedData {
  if (IS_SERVERLESS) {
    if (!memoryStore) {
      memoryStore = {
        version: STORE_VERSION,
        demoMode: false,
        live: createDefaultLiveWorkspace(),
        demo: null,
      };
    }
    return structuredClone(memoryStore);
  }

  ensureDataDir();
  if (!fs.existsSync(DATA_FILE)) {
    const initial: PersistedData = {
      version: STORE_VERSION,
      demoMode: false,
      live: createDefaultLiveWorkspace(),
      demo: null,
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }

  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedData>;
    if (parsed.version !== STORE_VERSION) {
      const resetStore: PersistedData = {
        version: STORE_VERSION,
        demoMode: false,
        live: createDefaultLiveWorkspace(),
        demo: null,
      };
      fs.writeFileSync(DATA_FILE, JSON.stringify(resetStore, null, 2), 'utf-8');
      return resetStore;
    }

    return {
      version: STORE_VERSION,
      demoMode: Boolean(parsed.demoMode),
      live: parsed.live ?? createDefaultLiveWorkspace(),
      demo: parsed.demo ?? null,
    };
  } catch {
    return {
      version: STORE_VERSION,
      demoMode: false,
      live: createDefaultLiveWorkspace(),
      demo: null,
    };
  }
}

function writeStore(data: PersistedData): void {
  if (IS_SERVERLESS) {
    memoryStore = structuredClone(data);
    return;
  }

  ensureDataDir();
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

export function getActiveWorkspace(): WorkspaceState {
  const store = readStore();
  if (store.demoMode) {
    if (!store.demo) {
      store.demo = buildDemoWorkspace();
      writeStore(store);
    }
    return { ...store.demo, isDemo: true };
  }
  return { ...store.live, isDemo: false };
}

export function setDemoMode(enabled: boolean): WorkspaceState {
  const store = readStore();
  store.demoMode = enabled;
  if (enabled && !store.demo) {
    store.demo = buildDemoWorkspace();
  }
  writeStore(store);
  return getActiveWorkspace();
}

export function resetDemoWorkspace(): WorkspaceState {
  const store = readStore();
  store.demo = buildDemoWorkspace();
  store.demoMode = true;
  writeStore(store);
  return getActiveWorkspace();
}

export function updateWorkspaceSetup(
  profile: BrandProfile,
  competitorsInput: Array<{ id?: string; name: string; url: string }>
): WorkspaceState {
  const store = readStore();
  const target = store.demoMode ? (store.demo ?? buildDemoWorkspace()) : store.live;

  const existingById = new Map(target.competitors.map((c) => [c.id, c]));
  const nextCompetitors: Competitor[] = competitorsInput.map((item, idx) => {
    const existing = item.id ? existingById.get(item.id) : undefined;
    const id = existing?.id || `comp-${Date.now()}-${idx}`;
    const compChanges = target.changes.filter((c) => c.competitorId === id);
    return {
      id,
      name: item.name.trim(),
      url: item.url.trim(),
      lastCheckedAt: existing?.lastCheckedAt ?? null,
      lastError: existing?.lastError ?? null,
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

  if (store.demoMode) {
    store.demo = target;
  } else {
    store.live = target;
  }
  writeStore(store);
  return getActiveWorkspace();
}

export function appendCheckResults(
  updatedCompetitors: Competitor[],
  newSnapshots: CheckSnapshot[],
  newChanges: PriceChange[],
  digest: DigestReport | null
): WorkspaceState {
  const store = readStore();
  const target = store.demoMode ? (store.demo ?? buildDemoWorkspace()) : store.live;

  target.snapshots = [...target.snapshots, ...newSnapshots].sort((a, b) =>
    a.capturedAt.localeCompare(b.capturedAt)
  );

  target.changes = [...newChanges, ...target.changes].sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  target.competitors = updatedCompetitors.map((comp) => ({
    ...comp,
    changeCount: target.changes.filter((c) => c.competitorId === comp.id).length,
  }));

  if (digest) {
    target.digest = digest;
  }

  if (store.demoMode) {
    store.demo = target;
  } else {
    store.live = target;
  }
  writeStore(store);
  return getActiveWorkspace();
}

export function saveDigest(digest: DigestReport): WorkspaceState {
  const store = readStore();
  const target = store.demoMode ? (store.demo ?? buildDemoWorkspace()) : store.live;
  target.digest = digest;
  if (store.demoMode) {
    store.demo = target;
  } else {
    store.live = target;
  }
  writeStore(store);
  return getActiveWorkspace();
}
