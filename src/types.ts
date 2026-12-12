export type ChangeType =
  | 'price_decrease'
  | 'price_increase'
  | 'new_item'
  | 'removed_item';

export interface MenuItem {
  name: string;
  price: number | null;
  category: string;
}

export interface Competitor {
  id: string;
  name: string;
  url: string;
  lastCheckedAt: string | null;
  lastError: string | null;
  changeCount: number;
}

export interface CheckSnapshot {
  id: string;
  competitorId: string;
  competitorName: string;
  date: string; // YYYY-MM-DD
  capturedAt: string; // ISO timestamp
  items: MenuItem[];
}

export interface PriceChange {
  id: string;
  competitor: string;
  competitorId: string;
  item: string;
  category: string;
  oldPrice: number | null;
  newPrice: number | null;
  type: ChangeType;
  date: string; // ISO timestamp or YYYY-MM-DD
}

export interface DigestReport {
  summary: string;
  generatedAt: string;
  changeCount: number;
}

export interface RestaurantProfile {
  name: string;
  city: string;
}

export interface WorkspaceState {
  profile: RestaurantProfile;
  competitors: Competitor[];
  snapshots: CheckSnapshot[];
  changes: PriceChange[];
  digest: DigestReport | null;
  isDemo: boolean;
}

export interface CandidateSite {
  url: string;
  title: string;
  description: string;
}

export interface CheckNowResponse {
  workspace: WorkspaceState;
  results: Array<{
    competitorId: string;
    competitorName: string;
    ok: boolean;
    itemsExtracted: number;
    changesDetected: number;
    error?: string;
  }>;
  digestError?: string;
}
