import React, { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  RefreshCw,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import type {
  LiveHuntResult,
  MarketItem,
  PolymarketOrderBook,
  VerificationResult,
} from '../types';
import {
  generateAudioBriefViaPollinations,
  verifyEvidenceViaPollinations,
} from '../services/pollinations';
import { fetchPolymarketBook } from '../services/markets';
import { computeDossierSha256, downloadTextFile } from '../utils/crypto';

interface TradingWorkbenchProps {
  market: MarketItem;
  aiEngine: 'workspace-gemini' | 'pollinations-byop';
  polliApiKey: string | null;
  selectedPolliModel: string;
  polliAudioModel: string;
  engineBar: React.ReactNode;
}

export const TradingWorkbench: React.FC<TradingWorkbenchProps> = ({
  market,
  aiEngine,
  polliApiKey,
  selectedPolliModel,
  polliAudioModel,
  engineBar,
}) => {
  const [outcomeSide, setOutcomeSide] = useState<'YES' | 'NO'>('YES');
  const [orderBook, setOrderBook] = useState<PolymarketOrderBook | null>(null);
  const [bookLoading, setBookLoading] = useState(false);

  const [huntResult, setHuntResult] = useState<LiveHuntResult | null>(null);
  const [huntLoading, setHuntLoading] = useState(false);
  const [huntError, setHuntError] = useState<string | null>(null);

  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [fetchUrlError, setFetchUrlError] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<VerificationResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const [limitPrice, setLimitPrice] = useState('0.50');
  const [sizeUsdc, setSizeUsdc] = useState('10');
  const [thesisNote, setThesisNote] = useState('');
  const [sha256Hash, setSha256Hash] = useState('');
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  useEffect(() => {
    setHuntResult(null);
    setHuntError(null);
    setSourceUrl('');
    setSourceText('');
    setFetchUrlError(null);
    setAnalysis(null);
    setAnalyzeError(null);
    setThesisNote('');
    setSha256Hash('');
    setOrderBook(null);
    const defaultPrice = Math.min(0.99, Math.max(0.01, market.probability / 100));
    setLimitPrice(defaultPrice.toFixed(2));
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
  }, [market.id, market.platform]);

  const loadOrderBook = async (side: 'YES' | 'NO') => {
    if (market.platform !== 'polymarket') return;
    const tokenId = side === 'YES' ? market.yesTokenId : market.noTokenId;
    if (!tokenId) return;

    setBookLoading(true);
    try {
      const book = await fetchPolymarketBook(tokenId);
      setOrderBook(book);
      if (book.bestAsk !== null) {
        setLimitPrice(book.bestAsk.toFixed(2));
      } else if (book.midpoint !== null) {
        setLimitPrice(book.midpoint.toFixed(2));
      }
    } catch {
      setOrderBook(null);
    } finally {
      setBookLoading(false);
    }
  };

  useEffect(() => {
    loadOrderBook(outcomeSide);
  }, [market.id, market.platform, market.yesTokenId, market.noTokenId, outcomeSide]);

  const marketKey = market.address || market.id;
  const activeTokenId =
    market.platform === 'polymarket'
      ? outcomeSide === 'YES'
        ? market.yesTokenId
        : market.noTokenId
      : undefined;

  useEffect(() => {
    let cancelled = false;
    if (!thesisNote.trim()) {
      setSha256Hash('');
      return;
    }
    computeDossierSha256({
      marketAddress: marketKey,
      side: outcomeSide,
      note: thesisNote.trim(),
      links: sourceUrl.trim() ? [sourceUrl.trim()] : [],
    }).then((hash) => {
      if (!cancelled) setSha256Hash(hash);
    });
    return () => {
      cancelled = true;
    };
  }, [marketKey, outcomeSide, thesisNote, sourceUrl]);

  const handleCatalystSearch = async () => {
    setHuntLoading(true);
    setHuntError(null);
    try {
      const res = await fetch('/api/ai/hunt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: market.question,
          cutoffTime: market.cutoffTime,
          queries: [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Catalyst search failed');
      setHuntResult(data as LiveHuntResult);
    } catch (err) {
      setHuntError(err instanceof Error ? err.message : 'Catalyst search failed');
    } finally {
      setHuntLoading(false);
    }
  };

  const handleFetchSourceUrl = async (targetUrl?: string) => {
    const urlToFetch = (targetUrl ?? sourceUrl).trim();
    if (!urlToFetch) return;
    if (targetUrl) setSourceUrl(targetUrl);
    setFetchingUrl(true);
    setFetchUrlError(null);
    try {
      const res = await fetch('/api/fetch-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlToFetch }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch URL text');
      setSourceText(String(data.text ?? ''));
    } catch (err) {
      setFetchUrlError(err instanceof Error ? err.message : 'Could not fetch URL content');
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleEstimateFairOdds = async () => {
    const textToAnalyze =
      sourceText.trim() ||
      huntResult?.summary ||
      `${market.question}\n${market.description}`;
    setAnalyzing(true);
    setAnalyzeError(null);
    try {
      let result: VerificationResult;
      if (aiEngine === 'pollinations-byop' && polliApiKey) {
        result = await verifyEvidenceViaPollinations(polliApiKey, selectedPolliModel, {
          question: market.question,
          cutoffTime: market.cutoffTime,
          sourceUrl,
          sourceText: textToAnalyze,
          mode: 'trading',
          probability: market.probability,
        });
      } else {
        const res = await fetch('/api/ai/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: market.question,
            cutoffTime: market.cutoffTime,
            sourceUrl,
            sourceText: textToAnalyze,
            mode: 'trading',
            probability: market.probability,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Fair-odds analysis failed');
        result = data as VerificationResult;
      }

      setAnalysis(result);
      if (result.edgeThesis || result.submissionNote) {
        setThesisNote(result.edgeThesis || result.submissionNote);
      }
      if (result.recommendedAction === 'BUY_YES') {
        setOutcomeSide('YES');
      } else if (result.recommendedAction === 'BUY_NO') {
        setOutcomeSide('NO');
      }
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Fair-odds estimation failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const parsedPrice = Math.min(0.99, Math.max(0.01, Number(limitPrice) || 0.5));
  const parsedSizeUsdc = Math.max(1, Number(sizeUsdc) || 10);
  const estShares = parsedSizeUsdc / parsedPrice;
  const maxPayout = estShares * 1.0;

  const impliedEdgePts =
    analysis?.fairProbability !== undefined
      ? outcomeSide === 'YES'
        ? analysis.fairProbability - parsedPrice * 100
        : 100 - analysis.fairProbability - parsedPrice * 100
      : null;

  const handleDownloadOrderJson = () => {
    downloadTextFile(
      'polymarket-order.json',
      JSON.stringify(
        {
          conditionId: marketKey,
          tokenId: activeTokenId || '',
          side: 'BUY',
          outcome: outcomeSide,
          price: parsedPrice,
          sizeUsdc: parsedSizeUsdc,
          shares: Number(estShares.toFixed(2)),
          negRisk: Boolean(market.negRisk),
          tickSize: market.tickSize || '0.01',
          fairProbability: analysis?.fairProbability,
          thesis: thesisNote.trim(),
          links: sourceUrl.trim() ? [sourceUrl.trim()] : [],
          sha256: sha256Hash,
          createdAt: new Date().toISOString(),
        },
        null,
        2
      ),
      'application/json'
    );
  };

  const handleDownloadBrief = () => {
    const md = [
      `# Market Alpha Brief (${market.platform})`,
      `- **Market**: ${market.question}`,
      `- **Outcome**: ${outcomeSide} @ $${parsedPrice.toFixed(2)}`,
      analysis?.fairProbability !== undefined
        ? `- **Estimated Fair YES**: ${analysis.fairProbability.toFixed(1)}%`
        : '',
      `- **Source URL**: ${sourceUrl.trim() || 'N/A'}`,
      sha256Hash ? `- **SHA-256**: ${sha256Hash}` : '',
      ``,
      `## Thesis`,
      thesisNote.trim() || market.description,
    ]
      .filter(Boolean)
      .join('\n');
    downloadTextFile('market-research-brief.md', md, 'text/markdown');
  };

  const handlePlayAudioBrief = async () => {
    const script =
      analysis?.briefScript ||
      `${market.question}. Market odds are ${market.probability.toFixed(1)} percent. ${thesisNote}`;
    if (!script.trim()) return;

    if (polliApiKey && aiEngine === 'pollinations-byop') {
      setAudioLoading(true);
      try {
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        const url = await generateAudioBriefViaPollinations(polliApiKey, polliAudioModel, script);
        setAudioUrl(url);
        const audio = new Audio(url);
        await audio.play();
      } catch {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(new SpeechSynthesisUtterance(script));
        }
      } finally {
        setAudioLoading(false);
      }
      return;
    }

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(script));
    }
  };

  const spread =
    orderBook?.bestBid !== null &&
    orderBook?.bestBid !== undefined &&
    orderBook?.bestAsk !== null &&
    orderBook?.bestAsk !== undefined
      ? (orderBook.bestAsk - orderBook.bestBid) * 100
      : null;

  return (
    <div className="space-y-6">
      {/* Market Overview */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-800 capitalize">{market.platform}</span>
              <span aria-hidden="true">·</span>
              <span>{market.category || 'Prediction Market'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Closes {market.cutoffTime}</span>
              {market.volumeOrPool && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{market.volumeOrPool}</span>
                </>
              )}
            </div>
            <h1 className="text-xl font-semibold text-slate-900 leading-snug text-balance">
              {market.question}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
              {market.description}
            </p>
          </div>

          <div className="flex items-center lg:flex-col lg:items-end justify-between gap-2 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
            <div className="text-right">
              <div className="text-xs text-slate-500">Implied YES Price</div>
              <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
                ${(market.probability / 100).toFixed(2)}{' '}
                <span className="text-sm font-normal text-slate-500">
                  ({market.probability.toFixed(1)}%)
                </span>
              </div>
            </div>
            <a
              href={market.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              <span>Trade on {market.platform === 'manifold' ? 'Manifold' : 'Polymarket'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          {engineBar}
          <button
            type="button"
            onClick={handlePlayAudioBrief}
            disabled={audioLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {audioLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
            <span>Audio Summary</span>
          </button>
        </div>
      </section>

      {/* Native Two-Column Market Intelligence + Order Ticket */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Live Catalyst & Fair-Odds Research */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Catalyst & Fair-Odds Research
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Scan real-time catalysts or inspect a reference URL to estimate fair odds.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCatalystSearch}
              disabled={huntLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {huntLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Globe className="w-3.5 h-3.5" />
              )}
              <span>Scan Live Catalysts</span>
            </button>
          </div>

          {huntError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
              {huntError}
            </div>
          )}

          {huntResult && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
              <div className="text-xs font-semibold text-slate-800">Live Web Signals</div>
              <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                {huntResult.summary}
              </p>
              {huntResult.sources.length > 0 && (
                <div className="pt-2 border-t border-slate-200 space-y-1">
                  {huntResult.sources.slice(0, 5).map((src, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <a
                        href={src.uri}
                        target="_blank"
                        rel="noreferrer"
                        className="text-slate-700 hover:text-blue-700 truncate"
                      >
                        {src.title}
                      </a>
                      <button
                        type="button"
                        onClick={() => handleFetchSourceUrl(src.uri)}
                        className="font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Load URL
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="Optional reference URL to fetch..."
              className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
            />
            <button
              type="button"
              onClick={() => handleFetchSourceUrl()}
              disabled={fetchingUrl || !sourceUrl.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {fetchingUrl && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Fetch URL</span>
            </button>
          </div>

          {fetchUrlError && (
            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900">
              {fetchUrlError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Supporting Notes / Source Excerpt (Optional)
            </label>
            <textarea
              rows={4}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="Paste filing, catalyst text, or leave blank to evaluate directly from live catalyst scan & market description..."
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleEstimateFairOdds}
              disabled={analyzing}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {analyzing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <TrendingUp className="w-3.5 h-3.5" />
              )}
              <span>Estimate Fair Odds & Edge</span>
            </button>
          </div>

          {analyzeError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
              {analyzeError}
            </div>
          )}

          {analysis && (
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-md text-xs">
                <div>
                  <div className="text-slate-500">Market Price</div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                    {market.probability.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Fair Estimate</div>
                  <div className="font-mono font-semibold tabular-nums text-blue-700 mt-0.5">
                    {(analysis.fairProbability ?? market.probability).toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Action Signal</div>
                  <div className="font-mono font-semibold text-slate-900 mt-0.5">
                    {analysis.recommendedAction || 'PASS'}
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                {analysis.edgeThesis || analysis.verdictReason}
              </p>
            </div>
          )}
        </section>

        {/* Right: Orderbook Snapshot & Trade Execution */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              {market.platform === 'polymarket' ? 'CLOB Order Ticket' : 'Position Calculator'}
            </h2>
            {market.platform === 'polymarket' && (
              <button
                type="button"
                onClick={() => loadOrderBook(outcomeSide)}
                disabled={bookLoading}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${bookLoading ? 'animate-spin' : ''}`} />
                <span>Refresh Book</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
            {(['YES', 'NO'] as const).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => setOutcomeSide(side)}
                className={`py-1.5 text-xs font-mono font-semibold rounded transition-colors cursor-pointer ${
                  outcomeSide === side
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Buy {side}
              </button>
            ))}
          </div>

          {market.platform === 'polymarket' && (
            <div className="border border-slate-200 rounded-md overflow-hidden text-xs">
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between font-mono text-[11px] text-slate-600 tabular-nums">
                <span>
                  Bid{' '}
                  {orderBook?.bestBid !== null && orderBook?.bestBid !== undefined
                    ? `$${orderBook.bestBid.toFixed(2)}`
                    : '—'}
                </span>
                <span>Spread {spread !== null ? `${spread.toFixed(1)}¢` : '—'}</span>
                <span>
                  Ask{' '}
                  {orderBook?.bestAsk !== null && orderBook?.bestAsk !== undefined
                    ? `$${orderBook.bestAsk.toFixed(2)}`
                    : '—'}
                </span>
              </div>
              {orderBook && (orderBook.bids.length > 0 || orderBook.asks.length > 0) ? (
                <div className="grid grid-cols-2 divide-x divide-slate-100 font-mono text-[11px] tabular-nums">
                  <div className="p-2 space-y-1">
                    <div className="text-slate-400">Top Bids</div>
                    {orderBook.bids.slice(0, 3).map((b, i) => (
                      <div key={i} className="flex justify-between text-emerald-700">
                        <span>${Number(b.price).toFixed(2)}</span>
                        <span className="text-slate-500">{Number(b.size).toFixed(0)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="p-2 space-y-1">
                    <div className="text-slate-400">Top Asks</div>
                    {orderBook.asks.slice(0, 3).map((a, i) => (
                      <div key={i} className="flex justify-between text-red-700">
                        <span>${Number(a.price).toFixed(2)}</span>
                        <span className="text-slate-500">{Number(a.size).toFixed(0)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-3 text-center text-[11px] text-slate-500">
                  {bookLoading ? 'Loading live CLOB depth...' : 'Orderbook depth unavailable'}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Limit Price ($)</label>
              <input
                type="number"
                min="0.01"
                max="0.99"
                step={market.tickSize || '0.01'}
                value={limitPrice}
                onChange={(e) => setLimitPrice(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Size (USDC)</label>
              <input
                type="number"
                min="1"
                step="1"
                value={sizeUsdc}
                onChange={(e) => setSizeUsdc(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1.5 text-xs font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-500 font-sans">Estimated Shares</span>
              <span className="text-slate-900">{estShares.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 font-sans">Max Settlement Payout</span>
              <span className="text-slate-900">${maxPayout.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 font-sans">Estimated Edge</span>
              <span
                className={
                  impliedEdgePts !== null && impliedEdgePts > 0
                    ? 'text-emerald-700 font-semibold'
                    : 'text-slate-700'
                }
              >
                {impliedEdgePts !== null
                  ? `${impliedEdgePts >= 0 ? '+' : ''}${impliedEdgePts.toFixed(1)} pts`
                  : 'Run Fair-Odds'}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Research Thesis (Included in Export)
            </label>
            <textarea
              rows={3}
              value={thesisNote}
              onChange={(e) => setThesisNote(e.target.value)}
              placeholder="Summary of why your fair-odds estimate diverges from market price..."
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="space-y-2">
            <a
              href={market.url}
              target="_blank"
              rel="noreferrer"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
            >
              <span>Trade on {market.platform === 'manifold' ? 'Manifold' : 'Polymarket'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            {market.platform === 'polymarket' ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadOrderJson}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CLOB Order JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBrief}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Brief (.md)</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleDownloadBrief}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Export Research Brief (.md)</span>
              </button>
            )}
          </div>

          {activeTokenId && (
            <div className="text-[11px] font-mono text-slate-400 truncate">
              Token {activeTokenId}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
