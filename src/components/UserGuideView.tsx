import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  ExternalLink,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import type { ProviderConfig } from '../config/providers';
import type { PollinationsModel } from '../types';

interface UserGuideViewProps {
  providerConfig: ProviderConfig;
  onUpdateProviderConfig: (next: ProviderConfig) => void;
  polliConnected: boolean;
  polliTextModels: PollinationsModel[];
}

export const UserGuideView: React.FC<UserGuideViewProps> = ({
  providerConfig,
  onUpdateProviderConfig,
  polliConnected,
  polliTextModels,
}) => {
  const [devOpen, setDevOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const toggleDelphi = () => {
    const nextDelphi = !providerConfig.enableDelphi;
    if (!nextDelphi && !providerConfig.enableExternalMarkets) return;
    onUpdateProviderConfig({ ...providerConfig, enableDelphi: nextDelphi });
  };

  const toggleExternal = () => {
    const nextExt = !providerConfig.enableExternalMarkets;
    if (!nextExt && !providerConfig.enableDelphi) return;
    onUpdateProviderConfig({ ...providerConfig, enableExternalMarkets: nextExt });
  };

  const cliSnippet = [
    '# Delphi evidence submission (requires agent/.env DELPHI_API_ACCESS_KEY)',
    'npx tsx agent/src/cli.ts submit --file evidence-dossier.json',
    '',
    '# Polymarket CLOB order execution (requires agent/.env POLYMARKET_PRIVATE_KEY)',
    'cd agent && npm install && npm run poly:order -- --file ../polymarket-order.json',
  ].join('\n');

  const branchSnippet = [
    'git init && git add . && git commit -m "ProofPulse main"',
    'git checkout -b hackathon/delphi',
  ].join('\n');

  return (
    <div className="space-y-6">
      {/* Quick Start for End Users */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="max-w-2xl">
          <h2 className="text-lg font-semibold text-slate-900">
            How ProofPulse Works
          </h2>
          <p className="text-sm text-slate-600 mt-1 leading-relaxed">
            ProofPulse helps you research prediction markets using verifiable primary sources—whether you are submitting factual evidence to Delphi or evaluating fair odds on Polymarket and Manifold.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2 border-t border-slate-100">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-blue-700">1. Choose a Market</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Browse live questions in the Market Feed or paste any custom Yes/No question and resolution cutoff date.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-blue-700">2. Verify Primary Facts</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Use Workspace AI or connect your own Pollinations account in the top bar to hunt official filings, registries, and live web sources.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-blue-700">3. Export & Act Safely</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Save verified dossiers or trade signals with SHA-256 fingerprints. Your private keys never enter the browser.
            </p>
          </div>
        </div>
      </section>

      {/* Workflow Comparison + Security */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Two Distinct Market Workflows
          </h3>
          <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
            <div className="pb-3 border-b border-slate-100">
              <div className="font-semibold text-slate-900 mb-1">
                Delphi Evidence Mining (3-Step Pipeline)
              </div>
              <p>
                Delphi pays rewards for dated primary facts that improve its AI forecast. Follow the structured 3-step pipeline: generate a hunt plan, verify a primary source before the cutoff, and lock one consistent direction (YES or NO, max 3 per market).
              </p>
            </div>
            <div>
              <div className="font-semibold text-slate-900 mb-1">
                Polymarket & Manifold (Market Alpha Terminal)
              </div>
              <p>
                Standard markets resolve on price discovery. ProofPulse loads live Polymarket orderbook bids and asks, scans real-time catalysts, estimates fair probability vs. market odds, and prepares a clean limit order ticket.
              </p>
            </div>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Active Market Providers
            </h3>
            <SlidersHorizontal className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Enable or disable Delphi or external prediction market providers across the workbench, feed, and ledger. At least one provider group must stay active.
          </p>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-md text-xs">
            <div className="p-3.5 flex items-center justify-between gap-4">
              <div>
                <div className="font-medium text-slate-900">Delphi Markets (Primary)</div>
                <div className="text-[11px] text-slate-500">
                  3-step evidence mining workflow & competition qualification tracker
                </div>
              </div>
              <button
                type="button"
                onClick={toggleDelphi}
                disabled={providerConfig.enableDelphi && !providerConfig.enableExternalMarkets}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  providerConfig.enableDelphi
                    ? 'bg-blue-700 text-white hover:bg-blue-800'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {providerConfig.enableDelphi ? 'Enabled' : 'Disabled'}
              </button>
            </div>

            <div className="p-3.5 flex items-center justify-between gap-4">
              <div>
                <div className="font-medium text-slate-900">
                  Other Providers (Polymarket & Manifold)
                </div>
                <div className="text-[11px] text-slate-500">
                  Live orderbook depth, catalyst scan & fair-odds trading signals
                </div>
              </div>
              <button
                type="button"
                onClick={toggleExternal}
                disabled={providerConfig.enableExternalMarkets && !providerConfig.enableDelphi}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  providerConfig.enableExternalMarkets
                    ? 'bg-blue-700 text-white hover:bg-blue-800'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {providerConfig.enableExternalMarkets ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>
                Pollinations Pay: {polliConnected ? 'Connected' : 'Optional BYOP'} ·{' '}
                {polliTextModels.length} free models available
              </span>
            </span>
          </div>
        </section>
      </div>

      {/* Delegating Submissions & Connecting Your Ledger */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Delegating Submissions & Connecting Your Ledger
          </h3>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            ProofPulse generates verified dossiers and order payloads directly in your browser while delegating authenticated API calls and wallet signatures to your own environment.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2 border-t border-slate-100 text-xs text-slate-600 leading-relaxed">
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-900">
              1. Export from Browser (Key-Free)
            </div>
            <p>
              The web app never asks for your Delphi API key or Polygon private key. Build your SHA-256 dossier (<code className="font-mono">evidence-dossier.json</code>) or Polymarket order (<code className="font-mono">polymarket-order.json</code>) here first.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="font-semibold text-slate-900">
              2. Sync Your Delphi Ledger JSON
            </div>
            <p>
              For Delphi markets, open the <strong>Delphi Ledger</strong> tab and click <strong>Sync Ledger JSON</strong> to import your local <code className="font-mono">agent/ledger.json</code> or backup file so rate limits (5/hr) and direction locks stay accurate.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="font-semibold text-slate-900">
              3. Hardware Ledger & Browser Wallets
            </div>
            <p>
              If you use a hardware Ledger wallet (via MetaMask or Rabby), register that same address on <code className="font-mono">delphi.fyi</code> for Delphi rewards, or sign Polymarket trades directly in-browser via <strong>Trade on Polymarket</strong> without exporting any private key.
            </p>
          </div>
        </div>
      </section>

      {/* Subtle Collapsible Developer & Open-Source Contributor Section */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => setDevOpen((prev) => !prev)}
          className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Code2 className="w-4 h-4 text-slate-500 shrink-0" />
            <div>
              <div className="text-sm font-semibold text-slate-900">
                For Developers & Contributors
              </div>
              <div className="text-xs text-slate-500">
                Build locally, run offline CLI submitters, split Git branches, or contribute on GitHub (MIT)
              </div>
            </div>
          </div>
          {devOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          )}
        </button>

        {devOpen && (
          <div className="px-6 pb-6 pt-2 border-t border-slate-100 space-y-5 text-xs">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-2">
                <div className="font-semibold text-slate-800">
                  1. Run Local Submission & Order CLIs
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Keep <code className="font-mono">DELPHI_API_ACCESS_KEY</code> and{' '}
                  <code className="font-mono">POLYMARKET_PRIVATE_KEY</code> strictly inside{' '}
                  <code className="font-mono">agent/.env</code>. Export JSON files from the UI and execute locally:
                </p>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md flex items-start justify-between gap-2">
                  <pre className="font-mono text-[11px] text-slate-700 overflow-x-auto">
                    {cliSnippet}
                  </pre>
                  <button
                    type="button"
                    onClick={() => copyText('cli', cliSnippet)}
                    className="inline-flex items-center gap-1 text-blue-700 hover:underline shrink-0 cursor-pointer"
                  >
                    {copiedId === 'cli' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-semibold text-slate-800">
                  2. Branch Isolation & Build Flags
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Set <code className="font-mono">VITE_ENABLE_DELPHI=false</code> on <code className="font-mono">main</code> or <code className="font-mono">VITE_ENABLE_EXTERNAL_MARKETS=false</code> on a dedicated hackathon branch:
                </p>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md flex items-start justify-between gap-2">
                  <pre className="font-mono text-[11px] text-slate-700 overflow-x-auto">
                    {branchSnippet}
                  </pre>
                  <button
                    type="button"
                    onClick={() => copyText('branch', branchSnippet)}
                    className="inline-flex items-center gap-1 text-blue-700 hover:underline shrink-0 cursor-pointer"
                  >
                    {copiedId === 'branch' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="pt-1 flex flex-wrap items-center gap-3 text-slate-600">
                  <span>MIT License</span>
                  <span aria-hidden="true">·</span>
                  <span>Skills in <code className="font-mono">.github/skills/</code></span>
                  <span aria-hidden="true">·</span>
                  <a
                    href="https://github.com/pollinations/pollinations/issues/new/choose"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                  >
                    <span>Submit to Pollinations Directory</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
