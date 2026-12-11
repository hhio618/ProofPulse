export type MarketPlatform = 'delphi' | 'manifold' | 'polymarket' | 'custom';

export type EvidenceDirection = 'YES' | 'NO' | 'NEUTRAL';

export type TradingAction = 'BUY_YES' | 'BUY_NO' | 'PASS';

export interface MarketItem {
  id: string;
  platform: MarketPlatform;
  address?: string;
  question: string;
  description: string;
  probability: number; // 0 to 100
  cutoffTime: string; // ISO date or readable string
  volumeOrPool?: string;
  url: string;
  status: 'open' | 'closed' | 'custom';
  category?: string;
  // Polymarket CLOB metadata
  yesTokenId?: string;
  noTokenId?: string;
  negRisk?: boolean;
  tickSize?: string;
  minOrderSize?: number;
}

export interface PolymarketOrderBook {
  tokenId: string;
  bestBid: number | null;
  bestAsk: number | null;
  midpoint: number | null;
  bids: Array<{ price: string; size: string }>;
  asks: Array<{ price: string; size: string }>;
}

export interface PrimarySearchQuery {
  query: string;
  targetInstitution: string;
  sourceType: string;
  rationale: string;
}

export interface HuntPlanResult {
  resolutionCriteria: string;
  cutoffSummary: string;
  keyEntities: string[];
  primarySearchQueries: PrimarySearchQuery[];
  disqualifiers: string[];
}

export interface GroundedSource {
  uri: string;
  title: string;
}

export interface LiveHuntResult {
  summary: string;
  sources: GroundedSource[];
}

export interface VerificationResult {
  isPrimarySource: boolean;
  isWithinCutoff: boolean;
  isCalculationOrSpeculation: boolean;
  recommendedDirection: EvidenceDirection;
  verdict: 'STRONG_EVIDENCE' | 'WEAK_OR_SECONDARY' | 'REJECT_RISK';
  verdictReason: string;
  sourceDate: string;
  verbatimQuote: string;
  submissionNote: string;
  briefScript: string;
  // Trading-specific edge fields
  fairProbability?: number;
  recommendedAction?: TradingAction;
  edgeThesis?: string;
}

export interface EvidenceDossier {
  id: string;
  createdAt: string;
  marketId: string;
  marketAddress: string;
  platform: MarketPlatform;
  kind: 'delphi_evidence' | 'trade_signal';
  question: string;
  cutoffTime: string;
  side: 'YES' | 'NO';
  note: string;
  links: string[];
  verbatimQuote: string;
  sourceDate: string;
  sha256: string;
  aiEngine: 'pollinations-byop' | 'delphi-cli';
  modelUsed: string;
  status: 'draft' | 'ready' | 'submitted_local';
  // Optional Polymarket trade signal fields
  tokenId?: string;
  limitPrice?: number;
  sizeUsdc?: number;
  fairProbability?: number;
  negRisk?: boolean;
}

export interface PollinationsModel {
  id: string;
  name?: string;
  type?: string;
  paid_only?: boolean;
  community?: boolean;
  capabilities?: string[];
  pricing?: Record<string, unknown>;
}
