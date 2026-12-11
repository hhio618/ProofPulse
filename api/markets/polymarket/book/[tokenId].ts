interface ApiRequest {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawParam = req.query?.tokenId;
  const fromQuery = Array.isArray(rawParam) ? rawParam[0] : rawParam;
  const fromPath = req.url?.split('?')[0]?.split('/').pop();
  const tokenId = String(fromQuery ?? fromPath ?? '').trim();

  if (!tokenId || !/^[a-zA-Z0-9_-]+$/.test(tokenId)) {
    res.status(400).json({ error: 'Valid Polymarket tokenId is required.' });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);

  try {
    const response = await fetch(
      `https://clob.polymarket.com/book?token_id=${encodeURIComponent(tokenId)}`,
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

    const raw = (await response.json()) as any;
    const bids = Array.isArray(raw?.bids) ? raw.bids.slice(0, 5) : [];
    const asks = Array.isArray(raw?.asks) ? raw.asks.slice(0, 5) : [];
    const bestBid = bids[0]?.price ? Number(bids[0].price) : null;
    const bestAsk = asks[0]?.price ? Number(asks[0].price) : null;
    const midpoint =
      bestBid !== null && bestAsk !== null
        ? Math.round(((bestBid + bestAsk) / 2) * 1000) / 1000
        : bestBid ?? bestAsk;

    res.status(200).json({
      tokenId,
      bestBid,
      bestAsk,
      midpoint,
      bids,
      asks,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to fetch Polymarket CLOB orderbook',
    });
  } finally {
    clearTimeout(timer);
  }
}
