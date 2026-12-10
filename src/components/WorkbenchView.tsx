import React, { useEffect, useState } from 'react';
import { Compass } from 'lucide-react';
import type { EvidenceDossier, MarketItem, PollinationsModel } from '../types';
import { DelphiWorkbench } from './DelphiWorkbench';
import { TradingWorkbench } from './TradingWorkbench';

interface WorkbenchViewProps {
  market: MarketItem | null;
  dossiers: EvidenceDossier[];
  enableDelphi: boolean;
  enableExternalMarkets: boolean;
  polliApiKey: string | null;
  polliTextModels: PollinationsModel[];
  selectedPolliModel: string;
  onSelectPolliModel: (model: string) => void;
  polliAudioModel: string;
  onSaveDossier: (dossier: EvidenceDossier) => void;
  onOpenCustomClaim: () => void;
}

export const WorkbenchView: React.FC<WorkbenchViewProps> = ({
  market,
  dossiers,
  enableDelphi,
  enableExternalMarkets,
  polliApiKey,
  polliTextModels,
  selectedPolliModel,
  onSelectPolliModel,
  polliAudioModel,
  onSaveDossier,
  onOpenCustomClaim,
}) => {
  const [aiEngine, setAiEngine] = useState<'workspace-gemini' | 'pollinations-byop'>(() =>
    polliApiKey ? 'pollinations-byop' : 'workspace-gemini'
  );
  const [customWorkflowMode, setCustomWorkflowMode] = useState<'delphi' | 'trading'>(
    enableDelphi ? 'delphi' : 'trading'
  );

  useEffect(() => {
    if (polliApiKey) {
      setAiEngine('pollinations-byop');
    }
  }, [polliApiKey]);

  const effectiveCustomMode = !enableDelphi
    ? 'trading'
    : !enableExternalMarkets
      ? 'delphi'
      : customWorkflowMode;

  if (!market) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 flex flex-col items-center justify-center text-center h-full">
        <Compass className="w-8 h-8 text-slate-400 mb-3" />
        <h2 className="text-base font-semibold text-slate-900">
          Select a Prediction Market to Begin
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 max-w-md">
          Choose an active market from the left feed, or create a custom claim to start researching.
        </p>
        <button
          type="button"
          onClick={onOpenCustomClaim}
          className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
        >
          Create Custom Claim
        </button>
      </div>
    );
  }

  const effectiveEngine =
    !polliApiKey && aiEngine === 'pollinations-byop' ? 'workspace-gemini' : aiEngine;

  const isDelphiMode =
    market.platform === 'delphi' ||
    (market.platform === 'custom' && effectiveCustomMode === 'delphi');

  const engineBar = (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
        <button
          type="button"
          onClick={() => setAiEngine('workspace-gemini')}
          className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            effectiveEngine === 'workspace-gemini'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Workspace AI
        </button>
        <button
          type="button"
          disabled={!polliApiKey}
          onClick={() => setAiEngine('pollinations-byop')}
          title={
            polliApiKey
              ? 'Use your connected Pollinations Pay balance'
              : 'Connect Pollinations Pay in the top bar first'
          }
          className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            effectiveEngine === 'pollinations-byop'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Pollinations Pay
        </button>
      </div>

      {effectiveEngine === 'pollinations-byop' && polliTextModels.length > 0 && (
        <select
          value={selectedPolliModel}
          onChange={(e) => onSelectPolliModel(e.target.value)}
          aria-label="Pollinations Model"
          className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-blue-600"
        >
          {polliTextModels.map((m) => (
            <option key={m.id} value={m.id}>
              {m.id}
            </option>
          ))}
        </select>
      )}

      {market.platform === 'custom' && enableDelphi && enableExternalMarkets && (
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          <button
            type="button"
            onClick={() => setCustomWorkflowMode('delphi')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              effectiveCustomMode === 'delphi'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Delphi 3-Step
          </button>
          <button
            type="button"
            onClick={() => setCustomWorkflowMode('trading')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              effectiveCustomMode === 'trading'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Market Alpha
          </button>
        </div>
      )}
    </div>
  );

  if (isDelphiMode) {
    return (
      <DelphiWorkbench
        market={market}
        dossiers={dossiers}
        aiEngine={effectiveEngine}
        polliApiKey={polliApiKey}
        selectedPolliModel={selectedPolliModel}
        polliAudioModel={polliAudioModel}
        onSaveDossier={onSaveDossier}
        engineBar={engineBar}
      />
    );
  }

  return (
    <TradingWorkbench
      market={market}
      aiEngine={effectiveEngine}
      polliApiKey={polliApiKey}
      selectedPolliModel={selectedPolliModel}
      polliAudioModel={polliAudioModel}
      engineBar={engineBar}
    />
  );
};
