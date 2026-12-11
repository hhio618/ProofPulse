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
    const response = await fetch('https://competition.delphi.fyi/markets.json', {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ProofPulse-Workbench/1.0',
      },
    });
    if (!response.ok) {
      throw new Error(`Upstream HTTP ${response.status}`);
    }

    const raw = (await response.json()) as unknown;
    const list = Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object' && Array.isArray((raw as { markets?: unknown[] }).markets)
        ? (raw as { markets: unknown[] }).markets
        : [];

    const markets = list
      .map((item: any, index: number) => {
        const address = String(
          item?.address ?? item?.marketAddress ?? item?.id ?? `delphi-${index + 1}`
        );
        const probRaw = Number(
          item?.odds?.yes ??
            item?.probability ??
            item?.yesProbability ??
            item?.price ??
            (typeof item?.odds === 'number' ? item.odds : 0.5)
        );
        const probability =
          probRaw <= 1 ? Math.round(probRaw * 1000) / 10 : Math.round(probRaw * 10) / 10;
        const cutoff =
          item?.closesAt ??
          item?.evidenceCutoffAt ??
          item?.cutoffTime ??
          item?.closeTime ??
          item?.resolutionTime ??
          item?.endTime ??
          '2026-12-11T17:00:00Z';

        const potTotalRaw =
          item?.pots && typeof item.pots === 'object'
            ? Number(item.pots.judgement ?? 0) + Number(item.pots.settlement ?? 0)
            : 0;
        const volumeOrPool = item?.rewardPool
          ? `${item.rewardPool} USDC.e`
          : potTotalRaw > 0
            ? `${Math.round(potTotalRaw >= 10000 ? potTotalRaw / 1e6 : potTotalRaw)} USDC.e Pool`
            : item?.liquidity
              ? `$${item.liquidity}`
              : item?.marketTier
                ? `Tier ${item.marketTier}`
                : 'Arena Pool';

        const isClosed =
          Boolean(item?.resolved || item?.closed) ||
          (typeof item?.status === 'string' && item.status.toLowerCase() !== 'open');

        return {
          id: address,
          address,
          platform: 'delphi' as const,
          question: String(item?.question ?? item?.title ?? 'Untitled Delphi Market'),
          description: String(
            item?.description ??
              item?.resolutionCriteria ??
              item?.rules ??
              'Delphi prediction market.'
          ),
          probability: Number.isFinite(probability) ? probability : 50,
          cutoffTime: String(cutoff),
          volumeOrPool,
          url: item?.delphiUrl
            ? String(item.delphiUrl)
            : item?.url
              ? String(item.url)
              : `https://delphi.fyi/markets/${address}`,
          status: isClosed ? ('closed' as const) : ('open' as const),
          category: item?.categoryLabel
            ? String(item.categoryLabel)
            : item?.category
              ? String(item.category)
              : 'Delphi',
        };
      })
      .slice(0, 30);

    res.status(200).json({
      markets,
      sourceStatus: markets.length > 0 ? 'live' : 'empty',
    });
  } catch (err) {
    res.status(200).json({
      markets: [],
      sourceStatus: 'unavailable',
      message:
        err instanceof Error ? err.message : 'Unable to reach competition.delphi.fyi/markets.json',
    });
  } finally {
    clearTimeout(timer);
  }
}
