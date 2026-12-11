import React, { useMemo, useRef, useState } from 'react';
import { Check, CheckCircle2, Copy, Download, Trash2, Upload } from 'lucide-react';
import type { EvidenceDossier } from '../types';
import { downloadTextFile } from '../utils/crypto';

interface LedgerViewProps {
  dossiers: EvidenceDossier[];
  onDeleteDossier: (id: string) => void;
  onImportDossiers: (imported: EvidenceDossier[]) => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  dossiers,
  onDeleteDossier,
  onImportDossiers,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedStepId, setCopiedStepId] = useState<string | null>(null);

  const cloneSetupSnippet = [
    'git clone https://github.com/hhio618/ProofPulse',
    'cd ProofPulse',
    'npm install',
    'cp agent/.env.example agent/.env',
    '# Open agent/.env and set DELPHI_API_ACCESS_KEY=<your-mainnet-key>',
  ].join('\n');

  const acceptTermsSnippet = [
    'npx tsx agent/src/cli.ts check',
    'npx tsx agent/src/cli.ts accept-terms',
  ].join('\n');

  const submitSnippet = [
    '# Submit your exported dossier (X-Agent-Model follows your chosen Pollinations model)',
    'npx tsx agent/src/cli.ts submit --file evidence-dossier.json',
    '',
    '# Optional screenshot/PDF attachment for X, Reddit, or paywalled links:',
    'npx tsx agent/src/cli.ts submit --file evidence-dossier.json --attach proof.png',
    '',
    '# Wait for verdict and USDC.e reward receipt:',
    'npx tsx agent/src/cli.ts result --id <submissionId> --wait',
  ].join('\n');

  const handleCopyStep = (stepId: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedStepId(stepId);
    setTimeout(() => setCopiedStepId(null), 1800);
  };

  const delphiDossiers = useMemo(
    () =>
      dossiers.filter(
        (d) => (d.kind ?? 'delphi_evidence') === 'delphi_evidence'
      ),
    [dossiers]
  );

  const stats = useMemo(() => {
    const uniqueMarkets = new Set(
      delphiDossiers.map((d) => d.marketAddress || d.marketId)
    );
    const oneHourAgo = Date.now() - 3600 * 1000;
    const recentHour = delphiDossiers.filter(
      (d) => new Date(d.createdAt).getTime() >= oneHourAgo
    ).length;

    return {
      total: delphiDossiers.length,
      uniqueMarkets: uniqueMarkets.size,
      recentHour,
    };
  }, [delphiDossiers]);

  const handleExportCsv = () => {
    const header =
      'id,createdAt,platform,marketAddress,side,status,sha256,links,note';
    const rows = delphiDossiers.map((d) =>
      [
        d.id,
        d.createdAt,
        d.platform,
        `"${d.marketAddress.replace(/"/g, '""')}"`,
        d.side,
        d.status,
        d.sha256,
        `"${d.links.join(' ').replace(/"/g, '""')}"`,
        `"${d.note.replace(/"/g, '""')}"`,
      ].join(',')
    );
    downloadTextFile('delphi-ledger.csv', [header, ...rows].join('\n'), 'text/csv');
  };

  const handleExportBackupJson = () => {
    downloadTextFile(
      'proofpulse-ledger.json',
      JSON.stringify(delphiDossiers, null, 2),
      'application/json'
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportFeedback(null);
    setImportError(null);

    try {
      const text = await file.text();
      const raw = JSON.parse(text) as any;
      const normalized: EvidenceDossier[] = [];

      if (Array.isArray(raw)) {
        for (const item of raw) {
          if (
            item &&
            item.marketAddress &&
            item.note &&
            item.side &&
            (item.kind ?? 'delphi_evidence') === 'delphi_evidence'
          ) {
            normalized.push({
              ...item,
              id: String(item.id || `imp-${Date.now()}-${normalized.length}`),
              kind: 'delphi_evidence',
              status: item.status === 'submitted_local' ? 'submitted_local' : 'draft',
              links: Array.isArray(item.links) ? item.links : [],
            });
          }
        }
      } else if (raw && Array.isArray(raw.submissions)) {
        for (const sub of raw.submissions) {
          if (sub && sub.marketAddress && sub.note) {
            normalized.push({
              id: `cli-${sub.idempotencyKey?.slice(0, 10) || Date.now()}-${normalized.length}`,
              createdAt: String(sub.submittedAt || new Date().toISOString()),
              marketId: String(sub.marketAddress),
              marketAddress: String(sub.marketAddress),
              platform: 'delphi',
              kind: 'delphi_evidence',
              question: `Delphi Market ${String(sub.marketAddress).slice(0, 12)}...`,
              cutoffTime: 'Synced from CLI',
              side: sub.side === 'NO' ? 'NO' : 'YES',
              note: String(sub.note),
              links: Array.isArray(sub.links) ? sub.links : [],
              verbatimQuote: '',
              sourceDate: String(sub.submittedAt || '').split('T')[0] || 'Synced',
              sha256: String(sub.idempotencyKey || ''),
              aiEngine: 'delphi-cli',
              modelUsed: 'delphi-cli',
              status: 'submitted_local',
            });
          }
        }
      }

      if (normalized.length === 0) {
        setImportError(
          'No Delphi ledger entries found. Expected proofpulse-ledger.json or agent/ledger.json.'
        );
        return;
      }

      onImportDossiers(normalized);
      setImportFeedback(
        `Synced ${normalized.length} Delphi ${normalized.length === 1 ? 'entry' : 'entries'}.`
      );
    } catch {
      setImportError('Could not parse selected JSON file.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Delphi Dossiers</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {stats.total}{' '}
            <span className="text-sm font-normal text-slate-400">saved locally</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Distinct Markets</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {stats.uniqueMarkets}{' '}
            <span className="text-sm font-normal text-slate-400">max 3/market</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Last 60 Minutes</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {stats.recentHour}{' '}
            <span className="text-sm font-normal text-slate-400">/ 5 max/hr</span>
          </div>
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Delphi Evidence Ledger
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enforces Delphi single-direction locks and rate limits. Import{' '}
              <code className="font-mono">agent/ledger.json</code> from your CLI or export your records.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Ledger</span>
            </button>
            {delphiDossiers.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleExportBackupJson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </>
            )}
          </div>
        </div>

        {(importFeedback || importError) && (
          <div
            className={`px-6 py-3 border-b text-xs ${
              importError
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {importError || importFeedback}
          </div>
        )}

        {delphiDossiers.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-800">No Delphi dossiers saved yet</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Verify a primary source in the Delphi Workbench and click "Save to Ledger", or click "Import Ledger" above to load your local agent/ledger.json.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Market & Note</th>
                  <th className="py-2.5 px-4">Direction</th>
                  <th className="py-2.5 px-4">SHA-256</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {delphiDossiers.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 max-w-md">
                      <div className="font-medium text-slate-900 truncate">{d.question}</div>
                      <div className="text-slate-600 mt-0.5 line-clamp-2">{d.note}</div>
                      <div className="text-[11px] text-slate-400 font-mono mt-1">
                        {d.marketAddress} · {d.createdAt.split('T')[0]}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {d.side}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {d.sha256 ? `${d.sha256.slice(0, 12)}...` : '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {d.status === 'submitted_local' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>CLI Submitted</span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">Saved Locally</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            let savedAgentId = '';
                            try {
                              savedAgentId =
                                localStorage.getItem('proofpulse_delphi_agent_id_v1')?.trim() || '';
                            } catch {
                              savedAgentId = '';
                            }
                            downloadTextFile(
                              'evidence-dossier.json',
                              JSON.stringify(
                                {
                                  marketAddress: d.marketAddress,
                                  side: d.side,
                                  note: d.note,
                                  links: d.links,
                                  sha256: d.sha256,
                                  platform: d.platform,
                                  question: d.question,
                                  cutoffTime: d.cutoffTime,
                                  sourceDate: d.sourceDate,
                                  verbatimQuote: d.verbatimQuote,
                                  ...(savedAgentId ? { agentId: savedAgentId } : {}),
                                  agentHarness:
                                    d.aiEngine === 'delphi-cli'
                                      ? 'proofpulse-cli'
                                      : 'proofpulse-pollinations-ui',
                                  agentModel: d.modelUsed || 'unknown',
                                  createdAt: d.createdAt,
                                },
                                null,
                                2
                              ),
                              'application/json'
                            );
                          }}
                          title="Download evidence-dossier.json for offline CLI submission"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download JSON</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteDossier(d.id)}
                          title="Delete entry"
                          className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Merged Step-by-Step Delphi Submission, Ledger & Wallet Guide */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Step-by-Step Guide: Clone Repo, Accept Terms, Submit Evidence &amp; Sync Ledger
          </h3>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            Delphi has no web-form submit button—every evidence submission goes through the Delphi Evidence API, and ProofPulse never stores your API key or wallet keys in the browser. Follow these five steps from start to finish:
          </p>
        </div>

        <ol className="divide-y divide-slate-100 border-t border-slate-100 text-xs text-slate-600 leading-relaxed">
          {/* Step 1 */}
          <li className="py-4 space-y-1.5">
            <div className="text-[11px] font-semibold text-blue-700 uppercase tracking-wide">
              Step 1 · Save &amp; Download Your Dossier JSON
            </div>
            <div className="font-semibold text-slate-900">
              Download <code className="font-mono">evidence-dossier.json</code> from the Workbench or this Ledger table
            </div>
            <p>
              In the <strong>Delphi Workbench</strong> tab, verify a dated primary source using your connected Pollinations Pay model, click <strong>Save to Ledger</strong>, and download <code className="font-mono">evidence-dossier.json</code> right away via <strong>Export JSON Dossier</strong> in Step 03—or download it anytime from the <strong>Delphi Ledger</strong> table above by clicking <strong>Download JSON</strong> on any saved row. ProofPulse automatically locks one consistent direction (<code className="font-mono">YES</code> or <code className="font-mono">NO</code>) per market and prevents exceeding 3 submissions per market.
            </p>
          </li>

          {/* Step 2 */}
          <li className="py-4 space-y-2">
            <div className="text-[11px] font-semibold text-blue-700 uppercase tracking-wide">
              Step 2 · Clone the Repository &amp; Configure Your Mainnet Key
            </div>
            <div className="font-semibold text-slate-900">
              Run the local CLI outside your browser
            </div>
            <p>
              Clone{' '}
              <a
                href="https://github.com/hhio618/ProofPulse"
                target="_blank"
                rel="noreferrer"
                className="text-blue-700 hover:underline font-medium"
              >
                github.com/hhio618/ProofPulse
              </a>{' '}
              onto your machine so you can run the air-gapped submission CLI in <code className="font-mono">agent/</code>. Sign in at{' '}
              <code className="font-mono">api-access.delphi.fyi</code> using the exact same sign-in method as{' '}
              <code className="font-mono">delphi.fyi</code>, make sure <strong>Mainnet</strong> is selected, and paste your key into{' '}
              <code className="font-mono">agent/.env</code> as <code className="font-mono">DELPHI_API_ACCESS_KEY</code>.
            </p>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-md flex items-start justify-between gap-3">
              <pre className="font-mono text-[11px] text-slate-700 overflow-x-auto">
                {cloneSetupSnippet}
              </pre>
              <button
                type="button"
                onClick={() => handleCopyStep('clone', cloneSetupSnippet)}
                className="inline-flex items-center gap-1 text-blue-700 hover:underline shrink-0 cursor-pointer"
              >
                {copiedStepId === 'clone' ? (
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
          </li>

          {/* Step 3 */}
          <li className="py-4 space-y-2">
            <div className="text-[11px] font-semibold text-blue-700 uppercase tracking-wide">
              Step 3 · Verify Access &amp; Accept Terms (One-Time Setup)
            </div>
            <div className="font-semibold text-slate-900">
              Confirm rate limits and accept the Delphi terms
            </div>
            <p>
              Run <code className="font-mono">check</code> to verify your Mainnet key, open markets, and remaining hourly quota. Then run <code className="font-mono">accept-terms</code> once per account—the CLI fetches the current terms version URL, asks for confirmation, and posts <code className="font-mono">termsVersion</code> so submissions are not blocked with <code className="font-mono">403 terms_not_accepted</code>.
            </p>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-md flex items-start justify-between gap-3">
              <pre className="font-mono text-[11px] text-slate-700 overflow-x-auto">
                {acceptTermsSnippet}
              </pre>
              <button
                type="button"
                onClick={() => handleCopyStep('terms', acceptTermsSnippet)}
                className="inline-flex items-center gap-1 text-blue-700 hover:underline shrink-0 cursor-pointer"
              >
                {copiedStepId === 'terms' ? (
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
          </li>

          {/* Step 4 */}
          <li className="py-4 space-y-2">
            <div className="text-[11px] font-semibold text-blue-700 uppercase tracking-wide">
              Step 4 · Submit Your Dossier Offline &amp; Track the Verdict
            </div>
            <div className="font-semibold text-slate-900">
              Send <code className="font-mono">evidence-dossier.json</code> before the cutoff deadline
            </div>
            <p>
              All submissions run offline through the CLI (never from the browser). Place the <code className="font-mono">evidence-dossier.json</code> file you downloaded from <strong>Workbench Step 03</strong> or <strong>Download JSON</strong> in the Ledger table above inside your cloned <code className="font-mono">ProofPulse/</code> folder (or pass its path to <code className="font-mono">--file</code>) and run <code className="font-mono">submit</code>. Because the Delphi judge fetches cited URLs without browser login, X, Reddit, and paywalled sites fail automated fetch—for those links, paste the key excerpt into your note and attach a screenshot (showing the URL and date) with <code className="font-mono">--attach</code>. PDFs, CSVs, PNGs, and JPGs are supported (max 3 items total: note + links + files &le; 3). If a network timeout occurs, retrying reuses the same <code className="font-mono">Idempotency-Key</code> without consuming another slot.
            </p>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-md flex items-start justify-between gap-3">
              <pre className="font-mono text-[11px] text-slate-700 overflow-x-auto">
                {submitSnippet}
              </pre>
              <button
                type="button"
                onClick={() => handleCopyStep('submit', submitSnippet)}
                className="inline-flex items-center gap-1 text-blue-700 hover:underline shrink-0 cursor-pointer"
              >
                {copiedStepId === 'submit' ? (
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
          </li>

          {/* Step 5 */}
          <li className="pt-4 space-y-1.5">
            <div className="text-[11px] font-semibold text-blue-700 uppercase tracking-wide">
              Step 5 · Sync <code className="font-mono">agent/ledger.json</code> &amp; Receive Wallet Payouts
            </div>
            <div className="font-semibold text-slate-900">
              Keep this Ledger synced and check your Delphi profile wallet
            </div>
            <p>
              After submitting, click <strong>Import Ledger</strong> at the top of this tab and select your local <code className="font-mono">agent/ledger.json</code> (or a previously exported <code className="font-mono">proofpulse-ledger.json</code>) so submission statuses, direction locks, and the 5/hour rate limit stay synchronized across devices. Whether you signed into <code className="font-mono">delphi.fyi</code> with MetaMask, Rabby, or a hardware Ledger wallet, Delphi assigns an embedded <strong>Delphi profile wallet</strong> where <code className="font-mono">USDC.e</code> rewards settle 24 hours after judgment (and again at market settlement).
            </p>
          </li>
        </ol>
      </section>
    </div>
  );
};
