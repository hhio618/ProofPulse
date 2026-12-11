interface ApiRequest {
  method?: string;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

function safeParseJsonStringArray(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((item) => String(item));
  }
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item));
      }
    } catch {
      return [];
    }
  }
  return [];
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
      'https://gamma-api.polymarket.com/markets?active=true&closed=false&limit=24&order=volume24hr&ascending=false',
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
      .filter((m) => m && m.question)
      .slice(0, 24)
      .map((m) => {
        const outcomes = safeParseJsonStringArray(m.outcomes);
        const prices = safeParseJsonStringArray(m.outcomePrices);
        const tokenIds = safeParseJsonStringArray(m.clobTokenIds);
        const yesIdx = outcomes.findIndex((o) => o.toLowerCase() === 'yes');
        const noIdx = outcomes.findIndex((o) => o.toLowerCase() === 'no');
        const targetIdx = yesIdx >= 0 ? yesIdx : 0;
        const oppIdx = noIdx >= 0 ? noIdx : targetIdx === 0 ? 1 : 0;
        const pNum = Number(prices[targetIdx] ?? 0.5);
        const probability = Number.isFinite(pNum) ? Math.round(pNum * 1000) / 10 : 50;
        const vol24 = Number(m.volume24hr ?? m.volumeNum ?? 0);

        return {
          id: String(m.id ?? m.conditionId ?? m.slug),
          address: m.conditionId ? String(m.conditionId) : undefined,
          platform: 'polymarket' as const,
          question: String(m.question),
          description: String(m.description ?? 'Polymarket prediction market.'),
          probability,
          cutoffTime: String(m.endDate ?? m.endDateIso ?? 'Active'),
          volumeOrPool:
            Number.isFinite(vol24) && vol24 > 0
              ? `$${Math.round(vol24).toLocaleString()} 24h`
              : 'Active',
          url: m.slug ? `https://polymarket.com/event/${m.slug}` : 'https://polymarket.com',
          status: 'open' as const,
          category: m.category ? String(m.category) : 'Polymarket',
          yesTokenId: tokenIds[targetIdx] || undefined,
          noTokenId: tokenIds[oppIdx] || undefined,
          negRisk: Boolean(m.negRisk),
          tickSize: m.orderPriceMinTickSize ? String(m.orderPriceMinTickSize) : '0.01',
          minOrderSize: Number(m.orderMinSize ?? 5),
        };
      });

    res.status(200).json({ markets, sourceStatus: markets.length > 0 ? 'live' : 'empty' });
  } catch (err) {
    res.status(502).json({
      markets: [],
      sourceStatus: 'unavailable',
      error: err instanceof Error ? err.message : 'Failed to fetch Polymarket markets',
    });
  } finally {
    clearTimeout(timer);
  }
}
