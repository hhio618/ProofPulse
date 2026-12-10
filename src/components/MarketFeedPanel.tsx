import React, { useMemo, useState } from 'react';
import { RefreshCw, Search, Plus } from 'lucide-react';
import type { EvidenceDossier, MarketItem, MarketPlatform } from '../types';

interface MarketFeedPanelProps {
  platform: MarketPlatform;
  onPlatformChange: (p: MarketPlatform) => void;
  enableDelphi: boolean;
  enableExternalMarkets: boolean;
  markets: MarketItem[];
  loading: boolean;
  feedNotice: string | null;
  selectedMarket: MarketItem | null;
  onSelectMarket: (m: MarketItem) => void;
  onRefresh: () => void;
  onCreateCustomMarket: (m: MarketItem) => void;
  dossiers: EvidenceDossier[];
}

export const MarketFeedPanel: React.FC<MarketFeedPanelProps> = ({
  platform,
  onPlatformChange,
  enableDelphi,
  enableExternalMarkets,
  markets,
  loading,
  feedNotice,
  selectedMarket,
  onSelectMarket,
  onRefresh,
  onCreateCustomMarket,
  dossiers,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [customQuestion, setCustomQuestion] = useState('');
  const [customAddress, setCustomAddress] = useState('');
  const [customCutoff, setCustomCutoff] = useState('2026-12-11T17:00:00Z');
  const [customProb, setCustomProb] = useState('50');
  const [customRules, setCustomRules] = useState('');

  const availablePlatforms = useMemo(() => {
    const tabs: Array<{ id: MarketPlatform; label: string }> = [];
    if (enableDelphi) tabs.push({ id: 'delphi', label: 'Delphi' });
    if (enableExternalMarkets) {
      tabs.push({ id: 'polymarket', label: 'Polymarket' });
      tabs.push({ id: 'manifold', label: 'Manifold' });
    }
    tabs.push({ id: 'custom', label: 'Custom' });
    return tabs;
  }, [enableDelphi, enableExternalMarkets]);

  const filteredMarkets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return markets;
    return markets.filter(
      (m) =>
        m.question.toLowerCase().includes(q) ||
        (m.category && m.category.toLowerCase().includes(q)) ||
        (m.address && m.address.toLowerCase().includes(q))
    );
  }, [markets, searchQuery]);

  const marketSlotCounts = useMemo(() => {
    const map = new Map<string, { count: number; side: string }>();
    for (const d of dossiers) {
      if ((d.kind ?? 'delphi_evidence') !== 'delphi_evidence') continue;
      const key = d.marketAddress || d.marketId;
      const existing = map.get(key);
      map.set(key, {
        count: (existing?.count ?? 0) + 1,
        side: existing?.side ?? d.side,
      });
    }
    return map;
  }, [dossiers]);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customQuestion.trim()) return;
    const probNum = Math.min(99.9, Math.max(0.1, Number(customProb) || 50));
    const addr = customAddress.trim() || `custom-${Date.now()}`;
    const item: MarketItem = {
      id: addr,
      address: addr,
      platform: 'custom',
      question: customQuestion.trim(),
      description:
        customRules.trim() || 'Custom binary claim evaluated against dated primary sources.',
      probability: probNum,
      cutoffTime: customCutoff.trim() || '2026-12-11T17:00:00Z',
      volumeOrPool: 'Custom Claim',
      url: enableDelphi ? 'https://delphi.fyi' : 'https://polymarket.com',
      status: 'custom',
      category: 'Manual Claim',
    };
    onCreateCustomMarket(item);
  };

  const tabGridClass =
    availablePlatforms.length === 4
      ? 'grid-cols-4'
      : availablePlatforms.length === 3
        ? 'grid-cols-3'
        : 'grid-cols-2';

  return (
    <div className="bg-white border border-slate-200 rounded-lg flex flex-col h-full">
      <div className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            Market Feed
          </h2>
          {platform !== 'custom' && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}
        </div>

        <div className={`grid ${tabGridClass} gap-1 p-1 bg-slate-100 rounded-md`}>
          {availablePlatforms.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onPlatformChange(tab.id)}
              className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                platform === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {platform !== 'custom' && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${platform} markets...`}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
            />
          </div>
        )}
      </div>

      {platform === 'custom' ? (
        <form onSubmit={handleCustomSubmit} className="p-4 space-y-3 overflow-y-auto">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Yes / No Market Question
            </label>
            <textarea
              rows={3}
              required
              value={customQuestion}
              onChange={(e) => setCustomQuestion(e.target.value)}
              placeholder="e.g. Will NOAA report El Nino conditions for December 2026?"
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Market Address / ID
              </label>
              <input
                type="text"
                value={customAddress}
                onChange={(e) => setCustomAddress(e.target.value)}
                placeholder="0x... or slug"
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                YES Odds (%)
              </label>
              <input
                type="number"
                min="1"
                max="99"
                step="0.1"
                value={customProb}
                onChange={(e) => setCustomProb(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Resolution Cutoff (UTC ISO)
            </label>
            <input
              type="text"
              value={customCutoff}
              onChange={(e) => setCustomCutoff(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Resolution Criteria (Optional)
            </label>
            <textarea
              rows={2}
              value={customRules}
              onChange={(e) => setCustomRules(e.target.value)}
              placeholder="Official agency release or specific resolution condition..."
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Load Claim into Workbench</span>
          </button>
        </form>
      ) : (
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {feedNotice && (
            <div className="p-3.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 space-y-2">
              <p className="leading-relaxed">{feedNotice}</p>
              <div className="flex flex-wrap items-center gap-3">
                {enableExternalMarkets && (
                  <>
                    <button
                      type="button"
                      onClick={() => onPlatformChange('polymarket')}
                      className="font-semibold text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Browse Polymarket
                    </button>
                    <span className="text-amber-400">·</span>
                    <button
                      type="button"
                      onClick={() => onPlatformChange('manifold')}
                      className="font-semibold text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Browse Manifold
                    </button>
                    <span className="text-amber-400">·</span>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => onPlatformChange('custom')}
                  className="font-semibold text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Paste Claim
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="space-y-1.5 animate-pulse">
                  <div className="h-3.5 bg-slate-100 rounded w-5/6" />
                  <div className="h-3 bg-slate-100 rounded w-1/2" />
                </div>
              ))}
            </div>
          ) : filteredMarkets.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-xs font-medium text-slate-700">
                No open markets found in {platform} feed.
              </p>
              <p className="text-xs text-slate-500">
                Use the Custom tab to enter any question and cutoff date directly.
              </p>
            </div>
          ) : (
            filteredMarkets.map((m) => {
              const isSelected = selectedMarket?.id === m.id && selectedMarket?.platform === m.platform;
              const slotInfo = m.platform === 'delphi' ? marketSlotCounts.get(m.address || m.id) : undefined;
              const shortCutoff = m.cutoffTime.includes('T')
                ? m.cutoffTime.split('T')[0]
                : m.cutoffTime;

              return (
                <button
                  key={`${m.platform}-${m.id}`}
                  type="button"
                  onClick={() => onSelectMarket(m)}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <p
                      className={`text-xs font-medium leading-snug line-clamp-2 ${
                        isSelected ? 'text-blue-950' : 'text-slate-900'
                      }`}
                    >
                      {m.question}
                    </p>
                    <span className="text-xs font-mono font-semibold tabular-nums text-slate-900 shrink-0">
                      {m.probability.toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <span>{m.category || m.platform}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{shortCutoff}</span>
                    {m.volumeOrPool && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{m.volumeOrPool}</span>
                      </>
                    )}
                    {slotInfo && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-blue-700 tabular-nums">
                          {slotInfo.count}/3 {slotInfo.side}
                        </span>
                      </>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
