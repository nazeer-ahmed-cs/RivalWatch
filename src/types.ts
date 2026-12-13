export type ChangeType =
  | 'new_arrival'
  | 'removed_product'
  | 'price_drop'
  | 'price_rise'
  | 'new_discount'
  | 'discount_change';

export interface ProductItem {
  name: string;
  productUrl: string | null;
  imageUrl?: string | null;
  currentPrice: number | null;
  originalPrice: number | null;
  currency: string | null;
  discountPercent: number | null;
  category: string;
}

export interface Competitor {
  id: string;
  name: string;
  url: string;
  lastCheckedAt: string | null;
  lastError: string | null;
  unstableWarning?: string | null;
  changeCount: number;
}

export interface CheckSnapshot {
  id: string;
  competitorId: string;
  competitorName: string;
  date: string; // YYYY-MM-DD
  capturedAt: string; // ISO timestamp
  products: ProductItem[];
}

export interface PriceChange {
  id: string;
  competitor: string;
  competitorId: string;
  product: string;
  url: string | null;
  category: string;
  type: ChangeType;
  oldPrice: number | null;
  newPrice: number | null;
  currency: string | null;
  discountPercent: number | null;
  previousDiscountPercent?: number | null;
  lowConfidence?: boolean;
  date: string; // ISO timestamp
}

export interface DigestReport {
  summary: string;
  generatedAt: string;
  changeCount: number;
}

export interface BrandProfile {
  name: string;
}

export interface WorkspaceState {
  profile: BrandProfile;
  competitors: Competitor[];
  snapshots: CheckSnapshot[];
  changes: PriceChange[];
  digest: DigestReport | null;
  isDemo: boolean;
  adminPasscodeRequired?: boolean;
  cronSecretConfigured?: boolean;
  lastAutomaticCheckAt?: string | null;
}

export interface CheckNowResponse {
  workspace: WorkspaceState;
  results: Array<{
    competitorId: string;
    competitorName: string;
    ok: boolean;
    productsExtracted: number;
    changesDetected: number;
    unstable?: boolean;
    error?: string;
  }>;
  digestError?: string;
}

export type SourceTestVerdict = 'good' | 'partial' | 'no_prices';

export interface SourceTestResult {
  url: string;
  productsFound: number;
  productsWithPrice: number;
  detectedCurrency: string | null;
  discountedCount: number;
  verdict: SourceTestVerdict;
  samples: Array<{
    name: string;
    currentPrice: number | null;
    currency: string | null;
    productUrl: string | null;
  }>;
}

export interface ExchangeRateInputs {
  USD: string;
  GBP: string;
}

export interface PkrDisplayOptions {
  enabled: boolean;
  rates: {
    USD: number | null;
    GBP: number | null;
  };
}

export type CompetitorCheckStatus =
  | 'queued'
  | 'scraping'
  | 'extracting'
  | 'saved'
  | 'error';

export interface CompetitorCheckState {
  status: CompetitorCheckStatus;
  message?: string;
}
