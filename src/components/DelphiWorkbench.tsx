import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Save,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import type {
  EvidenceDossier,
  HuntPlanResult,
  LiveHuntResult,
  MarketItem,
  PollinationsModel,
  VerificationResult,
} from '../types';
import {
  generateAudioBriefViaPollinations,
  generatePlanViaPollinations,
  verifyEvidenceViaPollinations,
} from '../services/pollinations';
import { computeDossierSha256, downloadTextFile } from '../utils/crypto';

interface DelphiWorkbenchProps {
  market: MarketItem;
  dossiers: EvidenceDossier[];
  aiEngine: 'workspace-gemini' | 'pollinations-byop';
  polliApiKey: string | null;
  selectedPolliModel: string;
  polliAudioModel: string;
  onSaveDossier: (dossier: EvidenceDossier) => void;
  engineBar: React.ReactNode;
}

export const DelphiWorkbench: React.FC<DelphiWorkbenchProps> = ({
  market,
  dossiers,
  aiEngine,
  polliApiKey,
  selectedPolliModel,
  polliAudioModel,
  onSaveDossier,
  engineBar,
}) => {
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
  const [agentIdInput, setAgentIdInput] = useState<string>(() => {
    try {
      return localStorage.getItem('proofpulse_delphi_agent_id_v1') || '';
    } catch {
      return '';
    }
  });
  const [sha256Hash, setSha256Hash] = useState('');
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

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
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
  }, [market.id, market.platform]);

  const marketKey = market.address || market.id;

  const existingMarketDossiers = useMemo(
    () =>
      dossiers.filter(
        (d) =>
          (d.marketAddress || d.marketId) === marketKey &&
          (d.kind ?? 'delphi_evidence') === 'delphi_evidence'
      ),
    [dossiers, marketKey]
  );

  const lockedDirection = existingMarketDossiers[0]?.side ?? null;
  const slotsUsed = existingMarketDossiers.length;

  useEffect(() => {
    if (lockedDirection) {
      setFinalSide(lockedDirection);
    }
  }, [lockedDirection]);

  useEffect(() => {
    let cancelled = false;
    if (!finalNote.trim()) {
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
  }, [marketKey, finalSide, finalNote, sourceUrl]);

  const directionConflict = Boolean(lockedDirection && lockedDirection !== finalSide);
  const marketSlotsFull = slotsUsed >= 3;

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
      let result: VerificationResult;
      if (aiEngine === 'pollinations-byop' && polliApiKey) {
        result = await verifyEvidenceViaPollinations(polliApiKey, selectedPolliModel, {
          question: market.question,
          cutoffTime: market.cutoffTime,
          sourceUrl,
          sourceText,
          committedDirection: lockedDirection ?? undefined,
          mode: 'delphi',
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
            mode: 'delphi',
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
      if (!lockedDirection && (result.recommendedDirection === 'YES' || result.recommendedDirection === 'NO')) {
        setFinalSide(result.recommendedDirection);
      }
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Evidence verification failed');
    } finally {
      setVerifying(false);
    }
  };

  const buildDossierObject = (): EvidenceDossier => ({
    id: `dos-${Date.now()}`,
    createdAt: new Date().toISOString(),
    marketId: market.id,
    marketAddress: marketKey,
    platform: market.platform,
    kind: 'delphi_evidence',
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
  });

  const handleSaveToLedger = () => {
    if (!finalNote.trim() || directionConflict || marketSlotsFull) return;
    onSaveDossier(buildDossierObject());
    setSavedFeedback('Delphi dossier saved to local ledger.');
  };

  const activeModelName =
    aiEngine === 'pollinations-byop' ? selectedPolliModel : 'gemini-4-hydrogen';

  const handleDownloadJson = () => {
    if (!finalNote.trim()) return;
    const dossier = buildDossierObject();
    const cleanAgentId = agentIdInput.trim();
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
          ...(cleanAgentId ? { agentId: cleanAgentId } : {}),
          agentHarness:
            aiEngine === 'pollinations-byop'
              ? 'proofpulse-pollinations-ui'
              : 'proofpulse-workspace-ui',
          agentModel: activeModelName,
          createdAt: dossier.createdAt,
        },
        null,
        2
      ),
      'application/json'
    );
  };

  const handleDownloadMarkdown = () => {
    if (!finalNote.trim()) return;
    const dossier = buildDossierObject();
    const md = [
      `# Delphi Primary Evidence Brief`,
      `- **Market**: ${dossier.question}`,
      `- **Market Address**: ${dossier.marketAddress}`,
      `- **Direction**: ${dossier.side}`,
      `- **Source URL**: ${dossier.links[0] || 'N/A'}`,
      `- **Source Date**: ${dossier.sourceDate}`,
      `- **Extracted At**: ${dossier.createdAt}`,
      `- **SHA-256**: ${dossier.sha256}`,
      ``,
      `## Submission Note`,
      dossier.note,
      ``,
      `## Verbatim Primary Quote`,
      `> ${dossier.verbatimQuote || 'See source text.'}`,
    ].join('\n');
    downloadTextFile('evidence-attachment.md', md, 'text/markdown');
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
      {/* Selected Delphi Market Header */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-blue-700">Delphi Evidence Mining</span>
              <span aria-hidden="true">·</span>
              <span>{market.category || 'Arena Market'}</span>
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
            <p className="text-xs text-slate-500 leading-relaxed pt-1">
              <strong>About Delphi:</strong> Delphi (by Gensyn) is an on-chain LMSR information market with AI-oracle settlement that pays <code className="font-mono">USDC.e</code> rewards for dated primary-source facts submitted before the evidence cutoff.
            </p>
          </div>

          <div className="flex items-center lg:flex-col lg:items-end justify-between gap-2 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
            <div className="text-right">
              <div className="text-xs text-slate-500">Current Forecast</div>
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
              <span>Open on Delphi</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          {engineBar}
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
        </div>
      </section>

      {/* Step 01: Primary-Source Hunt Plan */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              01. Primary-Source Hunt Plan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Decompose resolution criteria and target dated official registries instead of mainstream news.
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
            <div className="text-xs font-semibold text-slate-800">Live Web Grounded Findings</div>
            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
              {huntResult.summary}
            </p>
            {huntResult.sources.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-500">
                  Cited Sources (Click to load URL into Step 02 Verifier)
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

      {/* Step 02: Primary Source Verification */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            02. Source Verification & Fact Extraction
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Verify primary-source authenticity, cutoff freshness, and extract a dated verbatim quote.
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
            {fetchUrlError} — You can paste the source text directly below.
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

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            For X, Reddit, or paywalled URLs, paste key text above and attach a screenshot with URL + date when submitting.
          </span>
          <button
            type="button"
            onClick={handleVerifyEvidence}
            disabled={verifying || !sourceText.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {verifying ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5" />
            )}
            <span>Verify Evidence</span>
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
                Date: {verification.sourceDate} · Primary:{' '}
                {verification.isPrimarySource ? 'Yes' : 'No'} · Cutoff Valid:{' '}
                {verification.isWithinCutoff ? 'Yes' : 'No'}
              </div>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{verification.verdictReason}</p>
            {verification.verbatimQuote && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-800 italic">
                "{verification.verbatimQuote}"
              </div>
            )}
          </div>
        )}
      </section>

      {/* Step 03: Delphi SHA-256 Dossier & Guardrails */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              03. Delphi SHA-256 Dossier & Guardrails
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Lock your submission direction, compute the SHA-256 fingerprint, and export for your Delphi submitter.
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
            <span className="text-xs font-medium text-slate-700">Direction:</span>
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

          <div className="flex items-center gap-2">
            <label htmlFor="delphi-agent-id" className="text-xs font-medium text-slate-700 whitespace-nowrap">
              Agent ID (Optional):
            </label>
            <input
              id="delphi-agent-id"
              type="text"
              maxLength={64}
              value={agentIdInput}
              onChange={(e) => {
                const next = e.target.value;
                setAgentIdInput(next);
                try {
                  localStorage.setItem('proofpulse_delphi_agent_id_v1', next);
                } catch {
                  // ignore storage errors
                }
              }}
              placeholder="proofpulse-miner-01"
              className="w-44 px-2.5 py-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="text-xs text-slate-500 font-mono">
            Model Header: <span className="text-slate-800">{activeModelName}</span>
          </div>

          {sha256Hash && (
            <div className="text-xs text-slate-500 font-mono truncate max-w-md">
              SHA-256: <span className="text-slate-800">{sha256Hash}</span>
            </div>
          )}
        </div>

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
            Final Delphi Submission Note (Dated Fact + Primary Attribution)
          </label>
          <textarea
            rows={3}
            value={finalNote}
            onChange={(e) => setFinalNote(e.target.value)}
            placeholder="Dated primary-source summary ready for POST /v1/submissions..."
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
            <span>Export JSON Dossier</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadMarkdown}
            disabled={!finalNote.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Export Attachment (.md)</span>
          </button>
        </div>
      </section>
    </div>
  );
};
