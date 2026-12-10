import React, { useState } from 'react';
import { Check, Copy, Terminal, ExternalLink, GitBranch } from 'lucide-react';
import type { PollinationsModel } from '../types';

interface AgentKitViewProps {
  polliConnected: boolean;
  polliTextModels: PollinationsModel[];
}

export const AgentKitView: React.FC<AgentKitViewProps> = ({
  polliConnected,
  polliTextModels,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'polymarket' | 'delphi'>('polymarket');

  const copyCommand = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const polymarketCommands = [
    {
      id: 'poly-install',
      label: 'Install Local Agent Dependencies (@polymarket/clob-client + ethers)',
      cmd: 'cd agent && npm install',
    },
    {
      id: 'poly-book',
      label: 'Inspect Live Polymarket CLOB Orderbook (Public)',
      cmd: 'npm --prefix agent run poly:book -- --token <CLOB_TOKEN_ID>',
    },
    {
      id: 'poly-order',
      label: 'Sign & Post Limit Order from Exported JSON (Uses POLYMARKET_PRIVATE_KEY in agent/.env)',
      cmd: 'npm --prefix agent run poly:order -- --file polymarket-order.json',
    },
    {
      id: 'poly-orders',
      label: 'List Open CLOB Orders for Your Wallet',
      cmd: 'npm --prefix agent run poly:orders',
    },
  ];

  const delphiCommands = [
    {
      id: 'skill',
      label: 'Install Gensyn Official Delphi Skill for GitHub Copilot',
      cmd: 'npx skills add https://github.com/gensyn-ai/gensyn-delphi-skills --skill delphi --agent github-copilot',
    },
    {
      id: 'check',
      label: 'Check Delphi Rate Limits (5/hr) & Terms Status',
      cmd: 'npx tsx agent/src/cli.ts check',
    },
    {
      id: 'terms',
      label: 'Accept Delphi Evidence API Terms',
      cmd: 'npx tsx agent/src/cli.ts accept-terms',
    },
    {
      id: 'scan',
      label: 'Scan Open Competition Markets (canSubmit === true)',
      cmd: 'npx tsx agent/src/cli.ts scan',
    },
    {
      id: 'submit',
      label: 'Submit Exported Delphi Dossier with Guardrails',
      cmd: 'npx tsx agent/src/cli.ts submit --file evidence-dossier.json',
    },
  ];

  const gitBranchCmd = [
    'git init',
    'git add . && git commit -m "ProofPulse main (Polymarket + Manifold + Pollinations)"',
    'git checkout -b hackathon/delphi',
  ].join('\n');

  const activeCommands = activeTab === 'polymarket' ? polymarketCommands : delphiCommands;

  return (
    <div className="space-y-6">
      {/* CLI Runner Card */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Air-Gapped Local Agent CLIs
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Private keys (<code className="font-mono">POLYMARKET_PRIVATE_KEY</code> and{' '}
              <code className="font-mono">DELPHI_API_ACCESS_KEY</code>) stay strictly in{' '}
              <code className="font-mono">agent/.env</code> and never touch the browser.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('polymarket')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'polymarket'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Polymarket CLOB (Main)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('delphi')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'delphi'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Delphi Arena (Hackathon)
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
          {activeCommands.map((item) => (
            <div
              key={item.id}
              className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="text-xs font-medium text-slate-800">{item.label}</div>
                <pre className="text-[11px] font-mono text-slate-600 overflow-x-auto">
                  {item.cmd}
                </pre>
              </div>
              <button
                type="button"
                onClick={() => copyCommand(item.id, item.cmd)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedId === item.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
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
          ))}
        </div>
      </section>

      {/* Branching Strategy + Copilot + Pollinations Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Git Branch Strategy (Main vs. Hackathon)
            </h3>
            <GitBranch className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            When you push this project to GitHub, keep evergreen <strong>Polymarket + Manifold + Pollinations</strong> on <code className="font-mono">main</code>, and isolate competition scripts/submissions on a dedicated <code className="font-mono">hackathon/delphi</code> branch:
          </p>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-md flex items-start justify-between gap-2">
            <pre className="text-[11px] font-mono text-slate-700 overflow-x-auto">{gitBranchCmd}</pre>
            <button
              type="button"
              onClick={() => copyCommand('git-branch', gitBranchCmd)}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedId === 'git-branch' ? 'Copied' : 'Copy'}
            </button>
          </div>

          <div className="pt-2 space-y-1.5 text-xs text-slate-700">
            <div className="font-semibold text-slate-800">Copilot Skills & Rules Included</div>
            <div className="font-mono text-[11px] text-slate-600">
              .github/copilot-instructions.md · agent-delphi · agent-polymarket · web-pollinations · /evidence-miner · /pollinations-byop
            </div>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Pollinations.ai App Directory Readiness
            </h3>
            <Terminal className="w-4 h-4 text-slate-400" />
          </div>
          <ul className="space-y-2 text-xs text-slate-700">
            <li className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span>Pollinations Pay Widget (@pollinations/ui)</span>
              <span className="font-mono text-emerald-700">Loaded</span>
            </li>
            <li className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span>Visitor Wallet Connection</span>
              <span
                className={`font-mono ${polliConnected ? 'text-emerald-700' : 'text-slate-500'}`}
              >
                {polliConnected ? 'Connected' : 'Ready (Click Connect)'}
              </span>
            </li>
            <li className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span>Dynamic Free Models (paid_only: false)</span>
              <span className="font-mono tabular-nums text-slate-900">
                {polliTextModels.length} loaded
              </span>
            </li>
            <li className="flex items-center justify-between pb-1">
              <span>MIT License & Footer Attribution Badge</span>
              <span className="font-mono text-emerald-700">Configured</span>
            </li>
          </ul>
          <div className="pt-2 flex flex-wrap gap-3 text-xs">
            <a
              href="https://enter.pollinations.ai"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
            >
              <span>Create pk_ App Key</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <span className="text-slate-300">·</span>
            <a
              href="https://github.com/pollinations/pollinations/issues/new/choose"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
            >
              <span>Open App Submission Issue</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
