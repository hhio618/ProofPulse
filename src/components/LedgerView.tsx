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
    const delphiDossiers = dossiers.filter((d) => (d.kind ?? 'delphi_evidence') === 'delphi_evidence');
    const uniqueDelphiMarkets = new Set(
      delphiDossiers.map((d) => d.marketAddress || d.marketId)
    );
    const tradeSignals = dossiers.filter((d) => d.kind === 'trade_signal');
    const oneHourAgo = Date.now() - 3600 * 1000;
    const recentHour = delphiDossiers.filter(
      (d) => new Date(d.createdAt).getTime() >= oneHourAgo
    ).length;
    return {
      delphiTotal: delphiDossiers.length,
      uniqueDelphiMarkets: uniqueDelphiMarkets.size,
      recentHour,
      tradeSignalsCount: tradeSignals.length,
    };
  }, [dossiers]);

  const handleExportCsv = () => {
    const header =
      'id,kind,createdAt,platform,marketAddress,side,limitPrice,sizeUsdc,status,sha256,links,note';
    const rows = dossiers.map((d) =>
      [
        d.id,
        d.kind ?? 'delphi_evidence',
        d.createdAt,
        d.platform,
        `"${d.marketAddress.replace(/"/g, '""')}"`,
        d.side,
        d.limitPrice ?? '',
        d.sizeUsdc ?? '',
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
      {/* 4-Column Qualification & Signals Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Delphi Dossiers</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {stats.delphiTotal}{' '}
            <span className="text-sm font-normal text-slate-400">/ 10 target</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Delphi Markets</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {stats.uniqueDelphiMarkets}{' '}
            <span className="text-sm font-normal text-slate-400">/ 3 min</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Delphi Last 60m</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {stats.recentHour}{' '}
            <span className="text-sm font-normal text-slate-400">/ 5 max/hr</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Trade Signals Saved</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {stats.tradeSignalsCount}
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Evidence & Trade Signal Ledger
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tracks Delphi single-direction evidence dossiers alongside Polymarket/Manifold CLOB trade signals.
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
            <p className="text-sm font-medium text-slate-800">No entries saved yet</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Verify a primary source in the Workbench and click "Save to Ledger" to export Delphi dossiers or Polymarket CLOB order signals.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Market & Summary</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">Side / Order</th>
                  <th className="py-2.5 px-4">SHA-256</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {dossiers.map((d) => {
                  const isTrade = d.kind === 'trade_signal';
                  return (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-medium text-slate-900 truncate">{d.question}</div>
                        <div className="text-slate-600 mt-0.5 line-clamp-2">{d.note}</div>
                        <div className="text-[11px] text-slate-400 font-mono mt-1">
                          {d.platform} · {d.createdAt.split('T')[0]}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {isTrade ? 'CLOB Signal' : 'Delphi Dossier'}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                        {isTrade && d.limitPrice !== undefined
                          ? `BUY ${d.side} @ $${d.limitPrice.toFixed(2)} ($${d.sizeUsdc ?? 10})`
                          : d.side}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {d.sha256.slice(0, 12)}...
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
                            {d.status === 'submitted_local'
                              ? isTrade
                                ? 'Executed'
                                : 'Submitted'
                              : 'Ready for CLI'}
                          </span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const payload = isTrade
                                ? {
                                    conditionId: d.marketAddress,
                                    tokenId: d.tokenId || '',
                                    side: 'BUY',
                                    outcome: d.side,
                                    price: d.limitPrice,
                                    sizeUsdc: d.sizeUsdc,
                                    negRisk: Boolean(d.negRisk),
                                    thesis: d.note,
                                    links: d.links,
                                    sha256: d.sha256,
                                  }
                                : {
                                    marketAddress: d.marketAddress,
                                    side: d.side,
                                    note: d.note,
                                    links: d.links,
                                    sha256: d.sha256,
                                  };
                              downloadTextFile(
                                isTrade ? `polymarket-order-${d.id}.json` : `dossier-${d.id}.json`,
                                JSON.stringify(payload, null, 2),
                                'application/json'
                              );
                            }}
                            title="Download JSON for local CLI"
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
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
