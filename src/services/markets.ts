import type { MarketItem, MarketPlatform } from '../types';

export interface MarketFetchResponse {
  markets: MarketItem[];
  sourceStatus: 'live' | 'empty' | 'unavailable';
  message?: string;
}

export async function fetchMarketsByPlatform(
  platform: Exclude<MarketPlatform, 'custom'>
): Promise<MarketFetchResponse> {
  try {
    const res = await fetch(`/api/markets/${platform}`);
    if (res.ok) {
      const data = (await res.json()) as MarketFetchResponse;
      return data;
    }
  } catch {
    // Fall through to direct browser fetch for Manifold when deployed as static site
  }

  if (platform === 'manifold') {
    try {
      const direct = await fetch(
        'https://api.manifold.markets/v0/search-markets?sort=24-hour-vol&filter=open&contractType=BINARY&limit=24'
      );
      if (direct.ok) {
        const raw = (await direct.json()) as any[];
        const markets: MarketItem[] = (Array.isArray(raw) ? raw : [])
          .filter((m) => m && m.outcomeType === 'BINARY' && !m.isResolved)
          .slice(0, 24)
          .map((m) => ({
            id: String(m.id),
            platform: 'manifold',
            question: String(m.question ?? 'Untitled Manifold Market'),
            description: String(
              m.textDescription ??
                m.description ??
                (typeof m.uniqueBettorCount === 'number'
                  ? `Binary prediction market on Manifold Markets (${m.uniqueBettorCount} traders, ${Math.round(Number(m.totalLiquidity ?? 0)).toLocaleString()} M$ liquidity).`
                  : 'Binary prediction market on Manifold Markets.')
            ),
            probability: typeof m.probability === 'number' ? Math.round(m.probability * 1000) / 10 : 50,
            cutoffTime: m.closeTime ? new Date(Number(m.closeTime)).toISOString() : 'Open',
            volumeOrPool:
              typeof m.volume24Hours === 'number'
                ? `${Math.round(m.volume24Hours).toLocaleString()} M$ 24h`
                : 'Active',
            url: String(m.url ?? `https://manifold.markets/${m.slug ?? ''}`),
            status: 'open',
            category: Array.isArray(m.groupSlugs) && m.groupSlugs[0] ? String(m.groupSlugs[0]) : 'Manifold',
          }));
        return { markets, sourceStatus: markets.length > 0 ? 'live' : 'empty' };
      }
    } catch {
      // ignore
    }
  }

  return {
    markets: [],
    sourceStatus: 'unavailable',
    message: `Could not reach ${platform} market feed.`,
  };
}

export async function fetchPolymarketBook(tokenId: string) {
  const res = await fetch(`/api/markets/polymarket/book/${encodeURIComponent(tokenId)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Failed to load orderbook (${res.status})`);
  }
  return (await res.json()) as {
    tokenId: string;
    bestBid: number | null;
    bestAsk: number | null;
    midpoint: number | null;
    bids: Array<{ price: string; size: string }>;
    asks: Array<{ price: string; size: string }>;
  };
}
