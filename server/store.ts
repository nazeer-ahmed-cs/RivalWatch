import fs from 'fs';
import path from 'path';
import type {
  CheckSnapshot,
  Competitor,
  DigestReport,
  PriceChange,
  RestaurantProfile,
  WorkspaceState,
} from '../src/types.ts';
import { buildDemoWorkspace } from './demoData.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'rivalwatch.json');

interface PersistedData {
  demoMode: boolean;
  live: WorkspaceState;
  demo: WorkspaceState | null;
}

function createDefaultLiveWorkspace(): WorkspaceState {
  return {
    profile: {
      name: '',
      city: 'Lahore',
    },
    competitors: [],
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
  ensureDataDir();
  if (!fs.existsSync(DATA_FILE)) {
    const initial: PersistedData = {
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
    return {
      demoMode: Boolean(parsed.demoMode),
      live: parsed.live ?? createDefaultLiveWorkspace(),
      demo: parsed.demo ?? null,
    };
  } catch {
    return {
      demoMode: false,
      live: createDefaultLiveWorkspace(),
      demo: null,
    };
  }
}

function writeStore(data: PersistedData): void {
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
  profile: RestaurantProfile,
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
    city: profile.city.trim(),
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

  // Store one snapshot per competitor per check, with timestamp
  target.snapshots = [...target.snapshots, ...newSnapshots].sort((a, b) =>
    a.capturedAt.localeCompare(b.capturedAt)
  );

  // Prepend newly detected changes (newest first)
  target.changes = [...newChanges, ...target.changes].sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  // Recompute per-competitor change counts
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
