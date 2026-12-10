import React, { useState } from 'react';
import { Check, Copy, Terminal, ExternalLink } from 'lucide-react';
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

  const copyCommand = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const cliCommands = [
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
      label: 'Submit Exported ProofPulse Dossier with Guardrails',
      cmd: 'npx tsx agent/src/cli.ts submit --file evidence-dossier.json',
    },
  ];

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Local Delphi Evidence Mining CLI
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Your Delphi API key stays strictly in <code className="font-mono">agent/.env</code>. Export any verified dossier from the Workbench and submit safely from your terminal.
            </p>
          </div>
          <Terminal className="w-5 h-5 text-slate-400 shrink-0" />
        </div>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
          {cliCommands.map((item) => (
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            GitHub Copilot Skills Included
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            This repository ships with native Copilot Custom Instructions and Agent Skills in <code className="font-mono">.github/</code>:
          </p>
          <ul className="space-y-2 text-xs text-slate-700">
            <li className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
              <span className="font-mono text-slate-900">.github/copilot-instructions.md</span>
              <span className="text-slate-500">Security boundaries</span>
            </li>
            <li className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
              <span className="font-mono text-slate-900">.github/instructions/web-pollinations.instructions.md</span>
              <span className="text-slate-500">BYOP rules</span>
            </li>
            <li className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
              <span className="font-mono text-slate-900">.github/instructions/agent-delphi.instructions.md</span>
              <span className="text-slate-500">CLI guardrails</span>
            </li>
            <li className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
              <span className="font-mono text-slate-900">/evidence-miner</span>
              <span className="text-slate-500">Fact verification skill</span>
            </li>
            <li className="flex items-start justify-between gap-2">
              <span className="font-mono text-slate-900">/pollinations-byop</span>
              <span className="text-slate-500">App Directory audit</span>
            </li>
          </ul>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Pollinations.ai App Directory Readiness
          </h3>
          <ul className="space-y-2 text-xs text-slate-700">
            <li className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span>Pollinations Pay Widget (@pollinations/ui)</span>
              <span className="font-mono text-emerald-700">Loaded</span>
            </li>
            <li className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span>Visitor Wallet Connection</span>
              <span className={`font-mono ${polliConnected ? 'text-emerald-700' : 'text-slate-500'}`}>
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
