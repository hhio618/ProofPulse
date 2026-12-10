import dotenv from 'dotenv';
dotenv.config();

import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();
app.use(express.json({ limit: '1mb' }));

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  // Block RFC1918 and link-local IPv4 ranges
  const ipv4Match = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(lower);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 9000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ProofPulse-Workbench/1.0',
      },
    });
    if (!response.ok) {
      throw new Error(`Upstream HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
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

// 1. Delphi Competition Markets Proxy
app.get('/api/markets/delphi', async (_req: Request, res: Response) => {
  try {
    const raw = await fetchJsonWithTimeout('https://competition.delphi.fyi/markets.json');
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
        const probability = probRaw <= 1 ? Math.round(probRaw * 1000) / 10 : Math.round(probRaw * 10) / 10;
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
            item?.description ?? item?.resolutionCriteria ?? item?.rules ?? 'Delphi competition prediction market.'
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
          category: item?.category ? String(item.category) : 'Delphi Arena',
        };
      })
      .slice(0, 30);

    res.json({
      markets,
      sourceStatus: markets.length > 0 ? 'live' : 'empty',
    });
  } catch (err) {
    res.json({
      markets: [],
      sourceStatus: 'unavailable',
      message: err instanceof Error ? err.message : 'Unable to reach competition.delphi.fyi/markets.json',
    });
  }
});

// 2. Manifold Markets Proxy (uses /v0/search-markets since /v0/markets rejects sort=24-hour-vol)
app.get('/api/markets/manifold', async (_req: Request, res: Response) => {
  try {
    const raw = (await fetchJsonWithTimeout(
      'https://api.manifold.markets/v0/search-markets?sort=24-hour-vol&filter=open&contractType=BINARY&limit=24'
    )) as any[];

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
        category: Array.isArray(m.groupSlugs) && m.groupSlugs[0] ? String(m.groupSlugs[0]) : 'Manifold',
      }));

    res.json({ markets, sourceStatus: markets.length > 0 ? 'live' : 'empty' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch Manifold markets';
    res.status(502).json({
      markets: [],
      sourceStatus: 'unavailable',
      error: message,
      message,
    });
  }
});

// 3. Polymarket Gamma API Proxy (solves browser CORS & double-parses stringified arrays)
app.get('/api/markets/polymarket', async (_req: Request, res: Response) => {
  try {
    const raw = (await fetchJsonWithTimeout(
      'https://gamma-api.polymarket.com/markets?active=true&closed=false&limit=24&order=volume24hr&ascending=false'
    )) as any[];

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
          volumeOrPool: Number.isFinite(vol24) && vol24 > 0 ? `$${Math.round(vol24).toLocaleString()} 24h` : 'Active',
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

    res.json({ markets, sourceStatus: markets.length > 0 ? 'live' : 'empty' });
  } catch (err) {
    res.status(502).json({
      markets: [],
      sourceStatus: 'unavailable',
      error: err instanceof Error ? err.message : 'Failed to fetch Polymarket markets',
    });
  }
});

// 3b. Polymarket CLOB Live Orderbook Proxy (Public Read)
app.get('/api/markets/polymarket/book/:tokenId', async (req: Request, res: Response) => {
  try {
    const tokenId = String(req.params.tokenId ?? '').trim();
    if (!tokenId || !/^[a-zA-Z0-9_-]+$/.test(tokenId)) {
      res.status(400).json({ error: 'Valid Polymarket tokenId is required.' });
      return;
    }

    const raw = (await fetchJsonWithTimeout(
      `https://clob.polymarket.com/book?token_id=${encodeURIComponent(tokenId)}`
    )) as any;

    const bids = Array.isArray(raw?.bids) ? raw.bids.slice(0, 5) : [];
    const asks = Array.isArray(raw?.asks) ? raw.asks.slice(0, 5) : [];
    const bestBid = bids[0]?.price ? Number(bids[0].price) : null;
    const bestAsk = asks[0]?.price ? Number(asks[0].price) : null;
    const midpoint =
      bestBid !== null && bestAsk !== null
        ? Math.round(((bestBid + bestAsk) / 2) * 1000) / 1000
        : bestBid ?? bestAsk;

    res.json({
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
  }
});

// 4. Safe URL Text Fetcher for Primary Source Inspection
app.post('/api/fetch-url', async (req: Request, res: Response) => {
  try {
    const rawUrl = String(req.body?.url ?? '').trim();
    if (!rawUrl) {
      res.status(400).json({ error: 'URL is required.' });
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: 'Invalid URL format.' });
      return;
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      res.status(400).json({ error: 'Only HTTP/HTTPS URLs are supported.' });
      return;
    }

    if (isPrivateOrLocalHostname(parsed.hostname)) {
      res.status(403).json({ error: 'Local or private network URLs are blocked.' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    let textContent = '';
    let contentType = '';
    try {
      const upstream = await fetch(parsed.toString(), {
        signal: controller.signal,
        headers: {
          'User-Agent': 'ProofPulse-SourceFetcher/1.0',
          Accept: 'text/html,text/plain,application/json,text/csv',
        },
      });
      if (!upstream.ok) {
        res.status(502).json({ error: `Source returned HTTP ${upstream.status}` });
        return;
      }
      contentType = upstream.headers.get('content-type') ?? 'text/plain';
      const rawBody = await upstream.text();
      // Strip scripts/styles/tags cleanly to extract readable text
      const stripped = rawBody
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/\s+/g, ' ')
        .trim();
      textContent = stripped.slice(0, 12000);
    } finally {
      clearTimeout(timer);
    }

    res.json({
      url: parsed.toString(),
      contentType,
      extractedAt: new Date().toISOString(),
      text: textContent,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to fetch URL content.',
    });
  }
});

// 5. Gemini Primary-Source Hunt Planner
app.post('/api/ai/plan', async (req: Request, res: Response) => {
  try {
    const question = String(req.body?.question ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const cutoffTime = String(req.body?.cutoffTime ?? '').trim();
    const probability = req.body?.probability ?? 50;
    const platform = String(req.body?.platform ?? 'delphi');

    if (!question) {
      res.status(400).json({ error: 'Market question is required.' });
      return;
    }

    const ai = getGeminiClient();
    const prompt = [
      `Analyze this prediction market for primary-source evidence mining:`,
      `Platform: ${platform}`,
      `Question: ${question}`,
      `Current YES Probability: ${probability}%`,
      `Cutoff / Close Time: ${cutoffTime || 'Not specified'}`,
      `Description / Rules: ${description || 'Standard binary resolution'}`,
      ``,
      `Remember the Delphi Evidence Mining winning rules:`,
      `- Mainstream news headlines and opinion articles are rejected as publicly_available or low-signal.`,
      `- Fresh calculations on already-known numbers are rejected.`,
      `- Winning evidence comes from dated, unpriced primary sources: official statistical bureaus, government filings, hydrology/weather gauges, official registries, court/council minutes, or direct institutional releases.`,
      `Return a structured research plan with 5 targeted primary-source search queries.`,
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are a precision prediction-market evidence analyst. Never invent URLs or fake facts. Focus strictly on verifiable primary institutional sources.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            resolutionCriteria: { type: Type.STRING },
            cutoffSummary: { type: Type.STRING },
            keyEntities: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            primarySearchQueries: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  query: { type: Type.STRING },
                  targetInstitution: { type: Type.STRING },
                  sourceType: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                },
                required: ['query', 'targetInstitution', 'sourceType', 'rationale'],
              },
            },
            disqualifiers: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            'resolutionCriteria',
            'cutoffSummary',
            'keyEntities',
            'primarySearchQueries',
            'disqualifiers',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate hunt plan';
    res.status(500).json({ error: message });
  }
});

// 6. Gemini Live Web Grounded Primary Source Hunt
app.post('/api/ai/hunt', async (req: Request, res: Response) => {
  try {
    const question = String(req.body?.question ?? '').trim();
    const cutoffTime = String(req.body?.cutoffTime ?? '').trim();
    const queries = Array.isArray(req.body?.queries) ? req.body.queries.slice(0, 4) : [];

    if (!question) {
      res.status(400).json({ error: 'Market question is required.' });
      return;
    }

    const ai = getGeminiClient();
    const prompt = [
      `Find dated, authoritative primary-source evidence relevant to this prediction market:`,
      `Question: ${question}`,
      `Cutoff: ${cutoffTime || 'Current'}`,
      queries.length > 0 ? `Focus queries: ${queries.join(' | ')}` : '',
      ``,
      `Prioritize official government releases, statistical agencies, registries, court/regulatory filings, and institutional data over news commentary. Quote exact figures and publication dates clearly.`,
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const seenUris = new Set<string>();
    const sources: Array<{ uri: string; title: string }> = [];

    for (const chunk of rawChunks) {
      const uri = chunk?.web?.uri;
      const title = chunk?.web?.title;
      if (uri && !seenUris.has(uri)) {
        seenUris.add(uri);
        sources.push({ uri, title: title || uri });
      }
    }

    res.json({
      summary: (response.text ?? '').trim(),
      sources,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to run live search hunt';
    res.status(500).json({ error: message });
  }
});

// 7. Gemini Evidence Verifier & Submission Note Drafter
app.post('/api/ai/verify', async (req: Request, res: Response) => {
  try {
    const question = String(req.body?.question ?? '').trim();
    const cutoffTime = String(req.body?.cutoffTime ?? '').trim();
    const sourceUrl = String(req.body?.sourceUrl ?? '').trim();
    const sourceText = String(req.body?.sourceText ?? '').trim();
    const committedDirection = String(req.body?.committedDirection ?? '').trim();
    const mode = req.body?.mode === 'trading' ? 'trading' : 'delphi';
    const probability = Number(req.body?.probability ?? 50);

    if (!question || !sourceText) {
      res.status(400).json({ error: 'Market question and source text are required.' });
      return;
    }

    const ai = getGeminiClient();
    const prompt = [
      `Verify whether the following evidence snippet qualifies as strong, acceptable primary-source evidence for the market below.`,
      `Workflow Mode: ${mode === 'trading' ? 'Market Trading & Fair-Odds Edge (Polymarket/Manifold)' : 'Delphi Evidence Mining Competition'}`,
      `Market Question: ${question}`,
      `Current Market YES Probability: ${probability}%`,
      `Resolution Cutoff: ${cutoffTime || 'Not specified'}`,
      `Source URL: ${sourceUrl || 'Not provided'}`,
      committedDirection
        ? `Locked Portfolio Direction on this Market: ${committedDirection} (flag if this evidence pushes the opposite direction!)`
        : '',
      ``,
      `--- SOURCE TEXT ---`,
      sourceText.slice(0, 10000),
      `--- END SOURCE TEXT ---`,
      ``,
      `Evaluation Criteria:`,
      `1. Primary Source Check: Is this an official agency/registry/filing/primary release rather than a secondary news summary or blog?`,
      `2. Freshness & Cutoff: Is the fact dated and prior to the market cutoff?`,
      `3. No Speculation / Calculations: Is it an empirical fact rather than derived math or opinion?`,
      `4. Direction & Fair Probability: Does it shift probability toward YES, NO, or NEUTRAL? Estimate fairProbability (0-100) and recommendedAction (BUY_YES, BUY_NO, or PASS relative to current ${probability}% odds) plus a 1-2 sentence edgeThesis.`,
      `5. Draft a concise, high-signal submission note (max 450 chars) citing date, institution, and verbatim figure, plus a 20-second spoken audio brief script.`,
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are a strict prediction-market evidence judge and quantitative analyst. Only quote exact substrings present in the provided source text. Be conservative about rejecting secondary news.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isPrimarySource: { type: Type.BOOLEAN },
            isWithinCutoff: { type: Type.BOOLEAN },
            isCalculationOrSpeculation: { type: Type.BOOLEAN },
            recommendedDirection: { type: Type.STRING, enum: ['YES', 'NO', 'NEUTRAL'] },
            verdict: {
              type: Type.STRING,
              enum: ['STRONG_EVIDENCE', 'WEAK_OR_SECONDARY', 'REJECT_RISK'],
            },
            verdictReason: { type: Type.STRING },
            sourceDate: { type: Type.STRING },
            verbatimQuote: { type: Type.STRING },
            submissionNote: { type: Type.STRING },
            briefScript: { type: Type.STRING },
            fairProbability: { type: Type.NUMBER },
            recommendedAction: { type: Type.STRING, enum: ['BUY_YES', 'BUY_NO', 'PASS'] },
            edgeThesis: { type: Type.STRING },
          },
          required: [
            'isPrimarySource',
            'isWithinCutoff',
            'isCalculationOrSpeculation',
            'recommendedDirection',
            'verdict',
            'verdictReason',
            'sourceDate',
            'verbatimQuote',
            'submissionNote',
            'briefScript',
            'fairProbability',
            'recommendedAction',
            'edgeThesis',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to verify evidence';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ProofPulse server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
