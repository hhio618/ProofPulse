import React, { useMemo } from 'react';
import { Download, Trash2, CheckCircle2 } from 'lucide-react';
import type { EvidenceDossier } from '../types';
import { downloadTextFile } from '../utils/crypto';

interface LedgerViewProps {
  dossiers: EvidenceDossier[];
  onDeleteDossier: (id: string) => void;
  onToggleSubmitted: (id: string) => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  dossiers,
  onDeleteDossier,
  onToggleSubmitted,
}) => {
  const stats = useMemo(() => {
    const uniqueMarkets = new Set(dossiers.map((d) => d.marketAddress || d.marketId));
    const oneHourAgo = Date.now() - 3600 * 1000;
    const recentHour = dossiers.filter((d) => new Date(d.createdAt).getTime() >= oneHourAgo).length;
    const submittedCount = dossiers.filter((d) => d.status === 'submitted_local').length;
    return {
      total: dossiers.length,
      uniqueMarkets: uniqueMarkets.size,
      recentHour,
      submittedCount,
    };
  }, [dossiers]);

  const handleExportCsv = () => {
    const header = 'id,createdAt,platform,marketAddress,side,status,sha256,links,note';
    const rows = dossiers.map((d) =>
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
    downloadTextFile('proofpulse-ledger.csv', [header, ...rows].join('\n'), 'text/csv');
  };

  return (
    <div className="space-y-6">
      {/* 4-Column Qualification Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Saved Dossiers</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {stats.total} <span className="text-sm font-normal text-slate-400">/ 10 target</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Distinct Markets</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {stats.uniqueMarkets} <span className="text-sm font-normal text-slate-400">/ 3 min</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Last 60 Minutes</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {stats.recentHour} <span className="text-sm font-normal text-slate-400">/ 5 max/hr</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Marked Submitted</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {stats.submittedCount}
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Evidence Dossier Ledger</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enforces Delphi single-direction locks and tracks local submission readiness.
            </p>
          </div>
          {dossiers.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          )}
        </div>

        {dossiers.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-800">No dossiers saved yet</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Verify a primary source in the Evidence Workbench and click "Save to Ledger" to track your competition qualification progress.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Market & Note</th>
                  <th className="py-2.5 px-4">Side</th>
                  <th className="py-2.5 px-4">SHA-256</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {dossiers.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 max-w-md">
                      <div className="font-medium text-slate-900 truncate">{d.question}</div>
                      <div className="text-slate-600 mt-0.5 line-clamp-2">{d.note}</div>
                      <div className="text-[11px] text-slate-400 font-mono mt-1">
                        {d.platform} · {d.createdAt.split('T')[0]}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {d.side}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {d.sha256.slice(0, 12)}...
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onToggleSubmitted(d.id)}
                        className={`inline-flex items-center gap-1 text-xs font-medium cursor-pointer ${
                          d.status === 'submitted_local' ? 'text-emerald-700' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {d.status === 'submitted_local' ? 'Submitted' : 'Ready for CLI'}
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
                          title="Download JSON for agent CLI"
                          className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteDossier(d.id)}
                          title="Delete dossier"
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
