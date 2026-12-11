import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Compass,
  FolderCheck,
  Menu,
  Plus,
  X,
} from 'lucide-react';
import type {
  EvidenceDossier,
  MarketItem,
  MarketPlatform,
  PollinationsModel,
} from './types';
import {
  getInitialProviderConfig,
  saveProviderConfig,
  type ProviderConfig,
} from './config/providers';
import { fetchMarketsByPlatform } from './services/markets';
import {
  fetchPollinationsBalance,
  fetchPollinationsCatalog,
} from './services/pollinations';
import { MarketFeedPanel } from './components/MarketFeedPanel';
import { WorkbenchView } from './components/WorkbenchView';
import { LedgerView } from './components/LedgerView';
import { UserGuideView } from './components/UserGuideView';

type ActiveSection = 'workbench' | 'ledger' | 'guide';

const LEDGER_STORAGE_KEY = 'proofpulse_dossiers_v1';

export default function App() {
  const [section, setSection] = useState<ActiveSection>('workbench');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [providerConfig, setProviderConfig] = useState<ProviderConfig>(() =>
    getInitialProviderConfig()
  );

  const [platform, setPlatform] = useState<MarketPlatform>(() =>
    getInitialProviderConfig().enableDelphi ? 'delphi' : 'polymarket'
  );
  const [markets, setMarkets] = useState<MarketItem[]>([]);
  const [marketsLoading, setMarketsLoading] = useState(false);
  const [feedNotice, setFeedNotice] = useState<string | null>(null);
  const [selectedMarket, setSelectedMarket] = useState<MarketItem | null>(null);

  const [dossiers, setDossiers] = useState<EvidenceDossier[]>(() => {
    try {
      const saved = localStorage.getItem(LEDGER_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as EvidenceDossier[]) : [];
    } catch {
      return [];
    }
  });

  // Pollinations BYOP state
  const polliConnectRef = useRef<HTMLElement | null>(null);
  const [polliApiKey, setPolliApiKey] = useState<string | null>(null);
  const [polliBalance, setPolliBalance] = useState<number | null>(null);
  const [polliTextModels, setPolliTextModels] = useState<PollinationsModel[]>([]);
  const [selectedPolliModel, setSelectedPolliModel] = useState('openai/gpt-5.4-nano');
  const [polliSearchModel, setPolliSearchModel] = useState('community/pollinations-ai/polli');
  const [polliAudioModel, setPolliAudioModel] = useState('openai/tts-1');
  const [badgeImgFailed, setBadgeImgFailed] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(dossiers));
    } catch {
      // ignore storage quota errors
    }
  }, [dossiers]);

  const handleUpdateProviderConfig = (next: ProviderConfig) => {
    setProviderConfig(next);
    saveProviderConfig(next);
  };

  // Keep active platform & selected market consistent when providers are toggled
  useEffect(() => {
    if (!providerConfig.enableDelphi && platform === 'delphi') {
      setPlatform('polymarket');
    } else if (
      !providerConfig.enableExternalMarkets &&
      (platform === 'polymarket' || platform === 'manifold')
    ) {
      setPlatform('delphi');
    }

    if (!providerConfig.enableDelphi && section === 'ledger') {
      setSection('workbench');
    }

    if (selectedMarket) {
      if (!providerConfig.enableDelphi && selectedMarket.platform === 'delphi') {
        setSelectedMarket(null);
      } else if (
        !providerConfig.enableExternalMarkets &&
        (selectedMarket.platform === 'polymarket' || selectedMarket.platform === 'manifold')
      ) {
        setSelectedMarket(null);
      }
    }
  }, [providerConfig, platform, selectedMarket, section]);

  // Dynamic Pollinations model catalog discovery (paid_only: false defaults)
  useEffect(() => {
    fetchPollinationsCatalog()
      .then((catalog) => {
        setPolliTextModels(catalog.textModels);
        setSelectedPolliModel(catalog.defaultTextModel);
        setPolliSearchModel(catalog.defaultSearchModel);
        setPolliAudioModel(catalog.defaultAudioModel);
      })
      .catch(() => {
        setPolliTextModels([{ id: 'openai/gpt-5.4-nano', paid_only: false }]);
      });
  }, []);

  // Listen to <polli-connect> change event
  useEffect(() => {
    const el = polliConnectRef.current as (HTMLElement & { apiKey?: string }) | null;
    if (!el) return;

    const handleChange = async () => {
      const key = el.apiKey || null;
      setPolliApiKey(key);
      if (key) {
        const bal = await fetchPollinationsBalance(key);
        setPolliBalance(bal);
      } else {
        setPolliBalance(null);
      }
    };

    el.addEventListener('change', handleChange);
    return () => {
      el.removeEventListener('change', handleChange);
    };
  }, []);

  const loadMarkets = useCallback(async (targetPlatform: MarketPlatform) => {
    if (targetPlatform === 'custom') {
      setFeedNotice(null);
      setMarkets([]);
      return;
    }

    setMarketsLoading(true);
    setFeedNotice(null);

    const res = await fetchMarketsByPlatform(targetPlatform);
    setMarkets(res.markets);

    if (res.sourceStatus !== 'live' || res.markets.length === 0) {
      if (targetPlatform === 'delphi') {
        setFeedNotice(
          res.message
            ? `Delphi competition feed unavailable (${res.message}). Switch providers or paste a Custom Claim.`
            : 'Delphi competition feed returned 0 active markets right now. Paste a Custom Claim or switch providers.'
        );
      } else {
        setFeedNotice(res.message || `No live markets returned for ${targetPlatform}.`);
      }
    } else {
      setSelectedMarket((prev) =>
        prev && prev.platform === targetPlatform ? prev : res.markets[0]
      );
    }

    setMarketsLoading(false);
  }, []);

  useEffect(() => {
    loadMarkets(platform);
  }, [platform, loadMarkets]);

  const handleSaveDossier = (dossier: EvidenceDossier) => {
    setDossiers((prev) => [dossier, ...prev]);
  };

  const handleDeleteDossier = (id: string) => {
    setDossiers((prev) => prev.filter((d) => d.id !== id));
  };

  const handleImportDossiers = (imported: EvidenceDossier[]) => {
    setDossiers((prev) => {
      const existingKeys = new Set(
        prev.map((d) => `${d.marketAddress}:${d.sha256 || d.note}`)
      );
      const next = [...prev];
      for (const item of imported) {
        const key = `${item.marketAddress}:${item.sha256 || item.note}`;
        if (!existingKeys.has(key)) {
          existingKeys.add(key);
          next.unshift(item);
        }
      }
      return next;
    });
  };

  const handleOpenCustomClaim = () => {
    setSection('workbench');
    setPlatform('custom');
  };

  const qualificationStats = useMemo(() => {
    const delphiDossiers = dossiers.filter(
      (d) => (d.kind ?? 'delphi_evidence') === 'delphi_evidence'
    );
    const distinctMarkets = new Set(delphiDossiers.map((d) => d.marketAddress || d.marketId)).size;
    return {
      total: delphiDossiers.length,
      distinctMarkets,
    };
  }, [dossiers]);

  const sectionTitle =
    section === 'workbench'
      ? 'Evidence Workbench'
      : section === 'ledger'
        ? 'Delphi Ledger'
        : 'User Guide';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 bg-slate-900/30 z-30 lg:hidden"
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/logo.png"
                alt="ProofPulse logo"
                referrerPolicy="no-referrer"
                className="w-8 h-8 object-contain shrink-0"
              />
              <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
                ProofPulse
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            <button
              type="button"
              onClick={() => {
                setSection('workbench');
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                section === 'workbench'
                  ? 'bg-blue-50 text-blue-800 font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span>Evidence Workbench</span>
            </button>

            {providerConfig.enableDelphi && (
              <button
                type="button"
                onClick={() => {
                  setSection('ledger');
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  section === 'ledger'
                    ? 'bg-blue-50 text-blue-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <FolderCheck className="w-4 h-4 shrink-0" />
                  <span>Delphi Ledger</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] text-slate-500">
                  {qualificationStats.total}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setSection('guide');
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                section === 'guide'
                  ? 'bg-blue-50 text-blue-800 font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>User Guide</span>
            </button>
          </nav>
        </div>

        {/* Sidebar Bottom Summary */}
        <div className="p-4 border-t border-slate-200 space-y-3 text-xs">
          {providerConfig.enableDelphi && (
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-800">Delphi Summary</div>
              <div className="space-y-1 text-slate-600">
                <div className="flex items-center justify-between">
                  <span>Saved Dossiers</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {qualificationStats.total}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Distinct Markets</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {qualificationStats.distinctMarkets}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Rate Cap</span>
                  <span className="font-mono tabular-nums text-slate-900">5 / hr</span>
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setSection('guide');
              setMobileNavOpen(false);
            }}
            className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
          >
            Manage Active Providers
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, Primary actions on right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">ProofPulse</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 whitespace-nowrap">
                {sectionTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {polliApiKey && polliBalance !== null && (
              <span className="hidden md:inline text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                {polliBalance.toFixed(2)} Pollen
              </span>
            )}
            <polli-connect
              ref={polliConnectRef}
              app-key={import.meta.env.VITE_POLLINATIONS_APP_KEY || 'pk_proofpulse'}
              budget="10"
              expiry="7"
            />
            <button
              type="button"
              onClick={handleOpenCustomClaim}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Custom Claim</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {section === 'workbench' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4 lg:h-[calc(100vh-11rem)] lg:sticky lg:top-6">
                <MarketFeedPanel
                  platform={platform}
                  onPlatformChange={setPlatform}
                  enableDelphi={providerConfig.enableDelphi}
                  enableExternalMarkets={providerConfig.enableExternalMarkets}
                  markets={markets}
                  loading={marketsLoading}
                  feedNotice={feedNotice}
                  selectedMarket={selectedMarket}
                  onSelectMarket={(m) => setSelectedMarket(m)}
                  onRefresh={() => loadMarkets(platform)}
                  onCreateCustomMarket={(m) => setSelectedMarket(m)}
                  dossiers={dossiers}
                />
              </div>
              <div className="lg:col-span-8">
                <WorkbenchView
                  market={selectedMarket}
                  dossiers={dossiers}
                  enableDelphi={providerConfig.enableDelphi}
                  enableExternalMarkets={providerConfig.enableExternalMarkets}
                  polliApiKey={polliApiKey}
                  polliTextModels={polliTextModels}
                  selectedPolliModel={selectedPolliModel}
                  onSelectPolliModel={setSelectedPolliModel}
                  polliSearchModel={polliSearchModel}
                  polliAudioModel={polliAudioModel}
                  onSaveDossier={handleSaveDossier}
                  onOpenCustomClaim={handleOpenCustomClaim}
                />
              </div>
            </div>
          )}

          {section === 'ledger' && providerConfig.enableDelphi && (
            <LedgerView
              dossiers={dossiers}
              onDeleteDossier={handleDeleteDossier}
              onImportDossiers={handleImportDossiers}
            />
          )}

          {section === 'guide' && (
            <UserGuideView
              providerConfig={providerConfig}
              onUpdateProviderConfig={handleUpdateProviderConfig}
              polliConnected={Boolean(polliApiKey)}
              polliTextModels={polliTextModels}
            />
          )}
        </main>

        {/* Footer with Required Pollinations Attribution Badge */}
        <footer className="bg-white border-t border-slate-200 px-6 py-4">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <div>
              ProofPulse · MIT License · Pollinations Pay uses your own Pollen balance when connected.
            </div>
            <a
              href="https://pollinations.ai/?ref=badge"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center shrink-0 hover:opacity-90 transition-opacity"
            >
              {!badgeImgFailed ? (
                <img
                  src="https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg"
                  alt="Made with pollinations.ai"
                  referrerPolicy="no-referrer"
                  onError={() => setBadgeImgFailed(true)}
                  className="h-6 w-auto"
                />
              ) : (
                <span className="font-medium text-slate-700 hover:underline">
                  Made with pollinations.ai
                </span>
              )}
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}
