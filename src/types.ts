export type ChangeType =
  | 'price_decrease'
  | 'price_increase'
  | 'new_item'
  | 'removed_item'
  | 'new_deal';

export interface MenuItem {
  name: string;
  price: number | null;
  priceText?: string;
  dealText: string | null;
  category?: string;
}

export interface Competitor {
  id: string;
  name: string;
  url: string;
  lastCheckedAt: string | null;
  lastError: string | null;
  changeCount: number;
}

export interface DailySnapshot {
  competitorId: string;
  competitorName: string;
  date: string; // YYYY-MM-DD
  capturedAt: string; // ISO timestamp
  items: MenuItem[];
  sourceTitle?: string;
}

export interface PriceChange {
  id: string;
  competitor: string;
  competitorId: string;
  item: string;
  oldPrice: number | null;
  newPrice: number | null;
  type: ChangeType;
  date: string; // YYYY-MM-DD
  dealText?: string | null;
  previousDealText?: string | null;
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
  snapshots: DailySnapshot[];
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
