interface ApiRequest {
  method?: string;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate=30');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);

  try {
    const response = await fetch(
      'https://api.manifold.markets/v0/search-markets?sort=24-hour-vol&filter=open&contractType=BINARY&limit=24',
      {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'ProofPulse-Workbench/1.0',
        },
      }
    );
    if (!response.ok) {
      throw new Error(`Upstream HTTP ${response.status}`);
    }

    const raw = (await response.json()) as any[];
    const markets = (Array.isArray(raw) ? raw : [])
      .filter((m) => m && m.outcomeType === 'BINARY' && !m.isResolved)
      .slice(0, 24)
      .map((m) => ({
        id: String(m.id),
        platform: 'manifold' as const,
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
        status: 'open' as const,
        category:
          Array.isArray(m.groupSlugs) && m.groupSlugs[0] ? String(m.groupSlugs[0]) : 'Manifold',
      }));

    res.status(200).json({ markets, sourceStatus: markets.length > 0 ? 'live' : 'empty' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch Manifold markets';
    res.status(502).json({
      markets: [],
      sourceStatus: 'unavailable',
      error: message,
      message,
    });
  } finally {
    clearTimeout(timer);
  }
}
