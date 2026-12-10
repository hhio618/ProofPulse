import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  FileText,
  Globe,
  AlertTriangle,
  ShieldCheck,
  Volume2,
  Loader2,
  Save,
  TrendingUp,
} from 'lucide-react';
import type {
  EvidenceDossier,
  HuntPlanResult,
  LiveHuntResult,
  MarketItem,
  PollinationsModel,
  PolymarketOrderBook,
  VerificationResult,
} from '../types';
import {
  generateAudioBriefViaPollinations,
  generatePlanViaPollinations,
  verifyEvidenceViaPollinations,
} from '../services/pollinations';
import { fetchPolymarketBook } from '../services/markets';
import { computeDossierSha256, downloadTextFile } from '../utils/crypto';

interface WorkbenchViewProps {
  market: MarketItem | null;
  dossiers: EvidenceDossier[];
  polliApiKey: string | null;
  polliTextModels: PollinationsModel[];
  selectedPolliModel: string;
  onSelectPolliModel: (model: string) => void;
  polliAudioModel: string;
  onSaveDossier: (dossier: EvidenceDossier) => void;
  onOpenCustomClaim: () => void;
}

export const WorkbenchView: React.FC<WorkbenchViewProps> = ({
  market,
  dossiers,
  polliApiKey,
  polliTextModels,
  selectedPolliModel,
  onSelectPolliModel,
  polliAudioModel,
  onSaveDossier,
  onOpenCustomClaim,
}) => {
  const [aiEngine, setAiEngine] = useState<'workspace-gemini' | 'pollinations-byop'>(
    'workspace-gemini'
  );
  const [customWorkflowMode, setCustomWorkflowMode] = useState<'delphi' | 'trading'>('delphi');

  const [plan, setPlan] = useState<HuntPlanResult | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  const [huntResult, setHuntResult] = useState<LiveHuntResult | null>(null);
  const [huntLoading, setHuntLoading] = useState(false);
  const [huntError, setHuntError] = useState<string | null>(null);

  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [fetchUrlError, setFetchUrlError] = useState<string | null>(null);

  const [verification, setVerification] = useState<VerificationResult | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [finalSide, setFinalSide] = useState<'YES' | 'NO'>('YES');
  const [finalNote, setFinalNote] = useState('');
  const [sha256Hash, setSha256Hash] = useState('');
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  // Polymarket CLOB orderbook & trade order inputs
  const [orderBook, setOrderBook] = useState<PolymarketOrderBook | null>(null);
  const [bookLoading, setBookLoading] = useState(false);
  const [limitPrice, setLimitPrice] = useState('0.50');
  const [sizeUsdc, setSizeUsdc] = useState('10');

  const isDelphiMode = useMemo(() => {
    if (!market) return true;
    if (market.platform === 'delphi') return true;
    if (market.platform === 'custom') return customWorkflowMode === 'delphi';
    return false;
  }, [market, customWorkflowMode]);

  useEffect(() => {
    if (!polliApiKey && aiEngine === 'pollinations-byop') {
      setAiEngine('workspace-gemini');
    }
  }, [polliApiKey, aiEngine]);

  useEffect(() => {
    setPlan(null);
    setPlanError(null);
    setHuntResult(null);
    setHuntError(null);
    setSourceUrl('');
    setSourceText('');
    setFetchUrlError(null);
    setVerification(null);
    setVerifyError(null);
    setFinalNote('');
    setSha256Hash('');
    setSavedFeedback(null);
    setOrderBook(null);
    if (market) {
      const defaultPrice = Math.min(0.99, Math.max(0.01, market.probability / 100));
      setLimitPrice(defaultPrice.toFixed(2));
    }
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
  }, [market?.id, market?.platform]);

  // Fetch live Polymarket CLOB orderbook when a Polymarket token is selected
  useEffect(() => {
    let cancelled = false;
    if (!market || market.platform !== 'polymarket') return;
    const tokenId = finalSide === 'YES' ? market.yesTokenId : market.noTokenId;
    if (!tokenId) return;

    setBookLoading(true);
    fetchPolymarketBook(tokenId)
      .then((book) => {
        if (cancelled) return;
        setOrderBook(book);
        if (book.bestAsk !== null) {
          setLimitPrice(book.bestAsk.toFixed(2));
        } else if (book.midpoint !== null) {
          setLimitPrice(book.midpoint.toFixed(2));
        }
      })
      .catch(() => {
        if (!cancelled) setOrderBook(null);
      })
      .finally(() => {
        if (!cancelled) setBookLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [market?.id, market?.platform, market?.yesTokenId, market?.noTokenId, finalSide]);

  const marketKey = market ? market.address || market.id : '';

  const existingMarketDossiers = useMemo(() => {
    if (!marketKey) return [];
    return dossiers.filter(
      (d) => (d.marketAddress || d.marketId) === marketKey && d.kind === 'delphi_evidence'
    );
  }, [dossiers, marketKey]);

  const lockedDirection = isDelphiMode ? existingMarketDossiers[0]?.side ?? null : null;
  const slotsUsed = existingMarketDossiers.length;

  useEffect(() => {
    if (lockedDirection) {
      setFinalSide(lockedDirection);
    }
  }, [lockedDirection]);

  useEffect(() => {
    let cancelled = false;
    if (!market || !finalNote.trim()) {
      setSha256Hash('');
      return;
    }
    computeDossierSha256({
      marketAddress: marketKey,
      side: finalSide,
      note: finalNote.trim(),
      links: sourceUrl.trim() ? [sourceUrl.trim()] : [],
    }).then((hash) => {
      if (!cancelled) setSha256Hash(hash);
    });
    return () => {
      cancelled = true;
    };
  }, [market, marketKey, finalSide, finalNote, sourceUrl]);

  if (!market) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 flex flex-col items-center justify-center text-center h-full">
        <Compass className="w-8 h-8 text-slate-400 mb-3" />
        <h2 className="text-base font-semibold text-slate-900">
          Select a Prediction Market to Begin
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 max-w-md">
          Choose an active market from Delphi, Manifold, or Polymarket on the left, or create a custom claim to start hunting primary-source evidence.
        </p>
        <button
          type="button"
          onClick={onOpenCustomClaim}
          className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
        >
          Create Custom Claim
        </button>
      </div>
    );
  }

  const handleGeneratePlan = async () => {
    setPlanLoading(true);
    setPlanError(null);
    try {
      if (aiEngine === 'pollinations-byop' && polliApiKey) {
        const result = await generatePlanViaPollinations(polliApiKey, selectedPolliModel, market);
        setPlan(result);
      } else {
        const res = await fetch('/api/ai/plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: market.question,
            description: market.description,
            cutoffTime: market.cutoffTime,
            probability: market.probability,
            platform: market.platform,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to generate plan');
        setPlan(data as HuntPlanResult);
      }
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Unable to generate research plan');
    } finally {
      setPlanLoading(false);
    }
  };

  const handleLiveHunt = async () => {
    setHuntLoading(true);
    setHuntError(null);
    try {
      const queries = plan?.primarySearchQueries?.map((q) => q.query) ?? [];
      const res = await fetch('/api/ai/hunt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: market.question,
          cutoffTime: market.cutoffTime,
          queries,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Live web hunt failed');
      setHuntResult(data as LiveHuntResult);
    } catch (err) {
      setHuntError(err instanceof Error ? err.message : 'Live web search failed');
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

  const handleVerifyEvidence = async () => {
    if (!sourceText.trim()) return;
    setVerifying(true);
    setVerifyError(null);
    setSavedFeedback(null);
    try {
      const mode = isDelphiMode ? 'delphi' : 'trading';
      let result: VerificationResult;
      if (aiEngine === 'pollinations-byop' && polliApiKey) {
        result = await verifyEvidenceViaPollinations(polliApiKey, selectedPolliModel, {
          question: market.question,
          cutoffTime: market.cutoffTime,
          sourceUrl,
          sourceText,
          committedDirection: lockedDirection ?? undefined,
          mode,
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
            sourceText,
            committedDirection: lockedDirection ?? '',
            mode,
            probability: market.probability,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Verification failed');
        result = data as VerificationResult;
      }

      setVerification(result);
      if (result.submissionNote) {
        setFinalNote(result.submissionNote);
      }
      if (!lockedDirection) {
        if (result.recommendedAction === 'BUY_YES' || result.recommendedDirection === 'YES') {
          setFinalSide('YES');
        } else if (result.recommendedAction === 'BUY_NO' || result.recommendedDirection === 'NO') {
          setFinalSide('NO');
        }
      }
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Evidence verification failed');
    } finally {
      setVerifying(false);
    }
  };

  const directionConflict = Boolean(isDelphiMode && lockedDirection && lockedDirection !== finalSide);
  const marketSlotsFull = isDelphiMode && slotsUsed >= 3;

  const activeTokenId =
    market.platform === 'polymarket'
      ? finalSide === 'YES'
        ? market.yesTokenId
        : market.noTokenId
      : undefined;

  const parsedPrice = Math.min(0.99, Math.max(0.01, Number(limitPrice) || 0.5));
  const parsedSizeUsdc = Math.max(1, Number(sizeUsdc) || 10);
  const estShares = parsedSizeUsdc / parsedPrice;
  const maxPayout = estShares * 1.0;

  const impliedEdgePts =
    verification?.fairProbability !== undefined
      ? finalSide === 'YES'
        ? verification.fairProbability - parsedPrice * 100
        : 100 - verification.fairProbability - parsedPrice * 100
      : null;

  const buildDossierObject = (): EvidenceDossier => ({
    id: `dos-${Date.now()}`,
    createdAt: new Date().toISOString(),
    marketId: market.id,
    marketAddress: marketKey,
    platform: market.platform,
    kind: isDelphiMode ? 'delphi_evidence' : 'trade_signal',
    question: market.question,
    cutoffTime: market.cutoffTime,
    side: finalSide,
    note: finalNote.trim(),
    links: sourceUrl.trim() ? [sourceUrl.trim()] : [],
    verbatimQuote: verification?.verbatimQuote || '',
    sourceDate: verification?.sourceDate || 'Unspecified',
    sha256: sha256Hash,
    aiEngine,
    modelUsed: aiEngine === 'pollinations-byop' ? selectedPolliModel : 'gemini-4-hydrogen',
    status: 'ready',
    tokenId: activeTokenId,
    limitPrice: !isDelphiMode ? parsedPrice : undefined,
    sizeUsdc: !isDelphiMode ? parsedSizeUsdc : undefined,
    fairProbability: verification?.fairProbability,
    negRisk: market.negRisk,
  });

  const handleSaveToLedger = () => {
    if (!finalNote.trim() || directionConflict || marketSlotsFull) return;
    const dossier = buildDossierObject();
    onSaveDossier(dossier);
    setSavedFeedback(
      isDelphiMode ? 'Delphi dossier saved to ledger.' : 'Trade signal saved to ledger.'
    );
  };

  const handleDownloadJson = () => {
    if (!finalNote.trim()) return;
    const dossier = buildDossierObject();
    if (isDelphiMode) {
      downloadTextFile(
        'evidence-dossier.json',
        JSON.stringify(
          {
            marketAddress: dossier.marketAddress,
            side: dossier.side,
            note: dossier.note,
            links: dossier.links,
            sha256: dossier.sha256,
            platform: dossier.platform,
            question: dossier.question,
            cutoffTime: dossier.cutoffTime,
            sourceDate: dossier.sourceDate,
            verbatimQuote: dossier.verbatimQuote,
            createdAt: dossier.createdAt,
          },
          null,
          2
        ),
        'application/json'
      );
    } else {
      downloadTextFile(
        'polymarket-order.json',
        JSON.stringify(
          {
            conditionId: dossier.marketAddress,
            tokenId: dossier.tokenId || '',
            side: 'BUY',
            outcome: dossier.side,
            price: dossier.limitPrice,
            sizeUsdc: dossier.sizeUsdc,
            shares: Number(estShares.toFixed(2)),
            negRisk: Boolean(dossier.negRisk),
            tickSize: market.tickSize || '0.01',
            fairProbability: dossier.fairProbability,
            thesis: dossier.note,
            links: dossier.links,
            sha256: dossier.sha256,
            createdAt: dossier.createdAt,
          },
          null,
          2
        ),
        'application/json'
      );
    }
  };

  const handleDownloadMarkdown = () => {
    if (!finalNote.trim()) return;
    const dossier = buildDossierObject();
    const md = [
      `# ${isDelphiMode ? 'Delphi Primary Evidence Brief' : 'Market Alpha Research Brief'}`,
      `- **Platform**: ${dossier.platform}`,
      `- **Market**: ${dossier.question}`,
      `- **Market Address / Condition ID**: ${dossier.marketAddress}`,
      `- **Direction / Outcome**: ${dossier.side}`,
      !isDelphiMode && dossier.fairProbability !== undefined
        ? `- **Estimated Fair Probability**: ${dossier.fairProbability.toFixed(1)}% (Market Price: $${parsedPrice.toFixed(2)})`
        : '',
      `- **Source URL**: ${dossier.links[0] || 'N/A'}`,
      `- **Source Date**: ${dossier.sourceDate}`,
      `- **Extracted At**: ${dossier.createdAt}`,
      `- **SHA-256**: ${dossier.sha256}`,
      ``,
      `## ${isDelphiMode ? 'Submission Note' : 'Research Thesis'}`,
      dossier.note,
      ``,
      `## Verbatim Primary Quote`,
      `> ${dossier.verbatimQuote || 'See source text.'}`,
    ]
      .filter(Boolean)
      .join('\n');
    downloadTextFile(
      isDelphiMode ? 'evidence-attachment.md' : 'market-research-brief.md',
      md,
      'text/markdown'
    );
  };

  const handlePlayAudioBrief = async () => {
    const script =
      verification?.briefScript ||
      `${market.question}. Current market probability is ${market.probability.toFixed(1)} percent. ${finalNote}`;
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

  return (
    <div className="space-y-6">
      {/* Selected Market Summary */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-700 capitalize">{market.platform}</span>
              <span aria-hidden="true">·</span>
              <span>
                {isDelphiMode ? 'Delphi Evidence Mining' : 'Fair-Odds & Trading Alpha'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Cutoff {market.cutoffTime}</span>
              {market.address && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-500">
                    {market.address.length > 18
                      ? `${market.address.slice(0, 8)}...${market.address.slice(-6)}`
                      : market.address}
                  </span>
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
              <div className="text-xs text-slate-500">Market YES Odds</div>
              <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
                {market.probability.toFixed(1)}%
              </div>
            </div>
            <a
              href={market.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              <span>Open Market</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Engine & Mode Bar */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setAiEngine('workspace-gemini')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  aiEngine === 'workspace-gemini'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Workspace AI (Live Search)
              </button>
              <button
                type="button"
                disabled={!polliApiKey}
                onClick={() => setAiEngine('pollinations-byop')}
                title={
                  polliApiKey
                    ? 'Use your connected Pollinations Pay balance'
                    : 'Connect Pollinations Pay in the top bar first'
                }
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  aiEngine === 'pollinations-byop'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pollinations Pay (BYOP)
              </button>
            </div>

            {aiEngine === 'pollinations-byop' && polliTextModels.length > 0 && (
              <select
                value={selectedPolliModel}
                onChange={(e) => onSelectPolliModel(e.target.value)}
                aria-label="Pollinations Model"
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-blue-600"
              >
                {polliTextModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id}
                  </option>
                ))}
              </select>
            )}

            {market.platform === 'custom' && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                <button
                  type="button"
                  onClick={() => setCustomWorkflowMode('delphi')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    customWorkflowMode === 'delphi'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Delphi Mode
                </button>
                <button
                  type="button"
                  onClick={() => setCustomWorkflowMode('trading')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    customWorkflowMode === 'trading'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Trading Mode
                </button>
              </div>
            )}
          </div>

          {isDelphiMode ? (
            <div className="flex items-center gap-3 text-xs">
              <span className="text-slate-600 tabular-nums">
                Market Slots: <strong className="font-mono text-slate-900">{slotsUsed}/3</strong>
              </span>
              {lockedDirection && (
                <>
                  <span className="text-slate-300">·</span>
                  <span className="font-medium text-blue-700">
                    Direction Locked: {lockedDirection}
                  </span>
                </>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-3 text-xs text-slate-600 font-mono tabular-nums">
              {market.platform === 'polymarket' ? (
                bookLoading ? (
                  <span>Loading CLOB book...</span>
                ) : orderBook ? (
                  <span>
                    CLOB {finalSide}: Bid {orderBook.bestBid?.toFixed(2) ?? '—'} · Ask{' '}
                    {orderBook.bestAsk?.toFixed(2) ?? '—'}
                  </span>
                ) : (
                  <span>CLOB Ready</span>
                )
              ) : (
                <span>Fair-Odds Alpha Mode</span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Step 1: Primary-Source Hunt Planner & Live Grounded Search */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isDelphiMode
                ? '01. Primary-Source Hunt Plan'
                : '01. Resolution Criteria & Catalyst Hunt'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isDelphiMode
                ? 'Extract exact resolution criteria and target institutional primary sources instead of secondary news.'
                : 'Identify the authoritative resolution source and unpriced institutional data before market odds reprice.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleGeneratePlan}
              disabled={planLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {planLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{plan ? 'Refresh Hunt Plan' : 'Generate Hunt Plan'}</span>
            </button>
            <button
              type="button"
              onClick={handleLiveHunt}
              disabled={huntLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {huntLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Globe className="w-3.5 h-3.5" />
              )}
              <span>Run Live Web Search</span>
            </button>
          </div>
        </div>

        {planError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
            {planError}
          </div>
        )}

        {plan && (
          <div className="pt-2 space-y-4 border-t border-slate-100">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <div className="font-semibold text-slate-800">Resolution Criteria</div>
                <p className="text-slate-600 leading-relaxed">{plan.resolutionCriteria}</p>
              </div>
              <div className="space-y-1">
                <div className="font-semibold text-slate-800">Disqualifiers to Avoid</div>
                <ul className="list-disc pl-4 text-slate-600 space-y-0.5">
                  {plan.disqualifiers.map((d, idx) => (
                    <li key={idx}>{d}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-800 mb-2">
                Primary-Source Search Targets
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                {plan.primarySearchQueries.map((q, idx) => (
                  <div
                    key={idx}
                    className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <div className="text-xs font-medium text-slate-900 font-mono">
                        {q.query}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {q.targetInstitution} · {q.sourceType} — {q.rationale}
                      </div>
                    </div>
                    <a
                      href={`https://www.google.com/search?q=${encodeURIComponent(q.query)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                    >
                      <span>Search</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {huntError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
            {huntError}
          </div>
        )}

        {huntResult && (
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="text-xs font-semibold text-slate-800">
              Live Web Grounded Findings
            </div>
            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
              {huntResult.summary}
            </p>
            {huntResult.sources.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-500">
                  Cited Sources (Click to load URL into Step 2 Verifier)
                </div>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                  {huntResult.sources.map((src, idx) => (
                    <div
                      key={idx}
                      className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <a
                        href={src.uri}
                        target="_blank"
                        rel="noreferrer"
                        className="text-slate-800 hover:text-blue-700 truncate font-medium"
                      >
                        {src.title}
                      </a>
                      <button
                        type="button"
                        onClick={() => handleFetchSourceUrl(src.uri)}
                        className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Load into Verifier
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Step 2: Source Verification & Fact / Fair-Odds Extraction */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {isDelphiMode
              ? '02. Source Verification & Fact Extraction'
              : '02. Source Verification & Fair-Probability Edge'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isDelphiMode
              ? 'Fetch a primary source URL or paste raw institutional text to verify cutoff freshness and extract a verbatim quote.'
              : 'Verify primary evidence and estimate fair probability compared against current market odds.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://official-agency.gov/release-2026-12"
            className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
          />
          <button
            type="button"
            onClick={() => handleFetchSourceUrl()}
            disabled={fetchingUrl || !sourceUrl.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {fetchingUrl && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Fetch Page Text</span>
          </button>
        </div>

        {fetchUrlError && (
          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900">
            {fetchUrlError} — You can still paste the source text directly below.
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Primary Source Text / Verbatim Release
          </label>
          <textarea
            rows={5}
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            placeholder="Paste official text, statistical release, court minute, or click 'Fetch Page Text' above..."
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            {isDelphiMode
              ? 'Checks primary-source authenticity, cutoff timestamp, and calculation ban.'
              : 'Evaluates source authenticity and estimates fair YES probability vs market price.'}
          </span>
          <button
            type="button"
            onClick={handleVerifyEvidence}
            disabled={verifying || !sourceText.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {verifying ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isDelphiMode ? (
              <ShieldCheck className="w-3.5 h-3.5" />
            ) : (
              <TrendingUp className="w-3.5 h-3.5" />
            )}
            <span>{isDelphiMode ? 'Verify Evidence' : 'Verify & Estimate Edge'}</span>
          </button>
        </div>

        {verifyError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
            {verifyError}
          </div>
        )}

        {verification && (
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                {verification.verdict === 'STRONG_EVIDENCE' ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Verdict: Strong Primary Evidence</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-amber-700">
                    <AlertTriangle className="w-4 h-4" />
                    <span>
                      Verdict:{' '}
                      {verification.verdict === 'WEAK_OR_SECONDARY'
                        ? 'Weak / Secondary Source'
                        : 'High Rejection Risk'}
                    </span>
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-600 font-mono">
                Source Date: {verification.sourceDate} · Primary:{' '}
                {verification.isPrimarySource ? 'Yes' : 'No'} · Cutoff Valid:{' '}
                {verification.isWithinCutoff ? 'Yes' : 'No'}
              </div>
            </div>

            {!isDelphiMode && verification.fairProbability !== undefined && (
              <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-md text-xs">
                <div>
                  <div className="text-slate-500">Market YES Price</div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                    {market.probability.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Estimated Fair YES</div>
                  <div className="font-mono font-semibold tabular-nums text-blue-700 mt-0.5">
                    {verification.fairProbability.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Signal Action</div>
                  <div className="font-mono font-semibold text-slate-900 mt-0.5">
                    {verification.recommendedAction || 'PASS'}
                  </div>
                </div>
              </div>
            )}

            <p className="text-xs text-slate-700 leading-relaxed">
              {!isDelphiMode && verification.edgeThesis
                ? verification.edgeThesis
                : verification.verdictReason}
            </p>
            {verification.verbatimQuote && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-800 italic">
                "{verification.verbatimQuote}"
              </div>
            )}
          </div>
        )}
      </section>

      {/* Step 3: Separated Execution Package (Delphi Dossier vs Polymarket CLOB / Trade Signal) */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isDelphiMode
                ? '03. Delphi SHA-256 Dossier Packager'
                : market.platform === 'polymarket'
                  ? '03. Polymarket CLOB Order & Signal Packager'
                  : '03. Trade Signal & Research Brief Packager'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isDelphiMode
                ? 'Lock your submission direction, compute the SHA-256 fingerprint, and export for agent/src/cli.ts.'
                : market.platform === 'polymarket'
                  ? 'Configure limit order parameters from live CLOB odds and export polymarket-order.json for your local CLOB CLI (private key stays in agent/.env).'
                  : 'Package your fair-odds thesis with SHA-256 verification and save to your research ledger.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handlePlayAudioBrief}
            disabled={audioLoading || (!finalNote.trim() && !verification?.briefScript)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {audioLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
            <span>Audio Brief</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-700">
              {isDelphiMode ? 'Direction:' : 'Outcome:'}
            </span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              {(['YES', 'NO'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setFinalSide(dir)}
                  className={`px-3 py-1 text-xs font-mono font-semibold rounded transition-colors cursor-pointer ${
                    finalSide === dir
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {dir}
                </button>
              ))}
            </div>
          </div>

          {sha256Hash && (
            <div className="text-xs text-slate-500 font-mono truncate max-w-md">
              SHA-256: <span className="text-slate-800">{sha256Hash}</span>
            </div>
          )}
        </div>

        {/* Polymarket CLOB Order Inputs (Only shown in Trading Mode) */}
        {!isDelphiMode && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-md text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Limit Price (USDC)
              </label>
              <input
                type="number"
                min="0.01"
                max="0.99"
                step={market.tickSize || '0.01'}
                value={limitPrice}
                onChange={(e) => setLimitPrice(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono tabular-nums bg-white border border-slate-200 rounded text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Size (USDC)
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={sizeUsdc}
                onChange={(e) => setSizeUsdc(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono tabular-nums bg-white border border-slate-200 rounded text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <div className="font-medium text-slate-700 mb-1">Est. Shares / Payout</div>
              <div className="py-1.5 font-mono tabular-nums text-slate-900">
                {estShares.toFixed(1)} sh → ${maxPayout.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="font-medium text-slate-700 mb-1">Implied Edge</div>
              <div
                className={`py-1.5 font-mono font-semibold tabular-nums ${
                  impliedEdgePts !== null && impliedEdgePts > 0
                    ? 'text-emerald-700'
                    : 'text-slate-700'
                }`}
              >
                {impliedEdgePts !== null
                  ? `${impliedEdgePts >= 0 ? '+' : ''}${impliedEdgePts.toFixed(1)} pts`
                  : 'Run Step 2'}
              </div>
            </div>
            {activeTokenId && (
              <div className="sm:col-span-4 text-[11px] font-mono text-slate-500 truncate pt-1 border-t border-slate-200">
                CLOB Token ID ({finalSide}): {activeTokenId} · Tick {market.tickSize || '0.01'} ·{' '}
                {market.negRisk ? 'NegRisk' : 'Standard CTF'}
              </div>
            )}
          </div>
        )}

        {directionConflict && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Guardrail Blocked: You already have a {lockedDirection} dossier for this market. Submitting {finalSide} would cancel out your forecast improvement.
            </span>
          </div>
        )}

        {marketSlotsFull && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Guardrail Blocked: 3/3 submission slots are already filled for this market.
            </span>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            {isDelphiMode
              ? 'Final Delphi Submission Note (Dated Fact + Primary Attribution)'
              : 'Trade Thesis & Primary Evidence Summary'}
          </label>
          <textarea
            rows={3}
            value={finalNote}
            onChange={(e) => setFinalNote(e.target.value)}
            placeholder={
              isDelphiMode
                ? 'Dated primary-source summary ready for POST /v1/submissions...'
                : 'Dated primary-source proof justifying your fair-odds estimate...'
            }
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
          />
        </div>

        {savedFeedback && (
          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-800">
            {savedFeedback}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleSaveToLedger}
            disabled={!finalNote.trim() || directionConflict || marketSlotsFull}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save to Ledger</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            disabled={!finalNote.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {isDelphiMode ? 'Export Delphi JSON Dossier' : 'Export Polymarket Order JSON'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleDownloadMarkdown}
            disabled={!finalNote.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{isDelphiMode ? 'Export Attachment (.md)' : 'Export Research Brief (.md)'}</span>
          </button>
        </div>
      </section>
    </div>
  );
};
