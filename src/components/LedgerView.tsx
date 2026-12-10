import React, { useMemo, useRef, useState } from 'react';
import { Download, Trash2, CheckCircle2, Upload } from 'lucide-react';
import type { EvidenceDossier } from '../types';
import { downloadTextFile } from '../utils/crypto';

interface LedgerViewProps {
  dossiers: EvidenceDossier[];
  onDeleteDossier: (id: string) => void;
  onToggleSubmitted: (id: string) => void;
  onImportDossiers: (imported: EvidenceDossier[]) => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  dossiers,
  onDeleteDossier,
  onToggleSubmitted,
  onImportDossiers,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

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
              status: item.status ?? 'ready',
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
              aiEngine: 'workspace-gemini',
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
            <span className="text-sm font-normal text-slate-400">/ 10 target</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Distinct Markets</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {stats.uniqueMarkets}{' '}
            <span className="text-sm font-normal text-slate-400">/ 3 min</span>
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
              Enforces Delphi single-direction locks and rate limits. Sync your local{' '}
              <code className="font-mono">agent/ledger.json</code> or export backups.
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
              <span>Sync Ledger JSON</span>
            </button>
            {delphiDossiers.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleExportBackupJson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Backup JSON</span>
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
              Verify a primary source in the Delphi Workbench and click "Save to Ledger", or click "Sync Ledger JSON" above to import your local agent/ledger.json.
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
                      <button
                        type="button"
                        onClick={() => onToggleSubmitted(d.id)}
                        className={`inline-flex items-center gap-1 text-xs font-medium cursor-pointer ${
                          d.status === 'submitted_local'
                            ? 'text-emerald-700'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {d.status === 'submitted_local' ? 'Submitted' : 'Ready'}
                        </span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            downloadTextFile(
                              `dossier-${d.id}.json`,
                              JSON.stringify(
                                {
                                  marketAddress: d.marketAddress,
                                  side: d.side,
                                  note: d.note,
                                  links: d.links,
                                  sha256: d.sha256,
                                },
                                null,
                                2
                              ),
                              'application/json'
                            )
                          }
                          title="Download JSON"
                          className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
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
    </div>
  );
};
