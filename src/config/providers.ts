export interface ProviderConfig {
  enableDelphi: boolean;
  enableExternalMarkets: boolean;
}

const STORAGE_KEY = 'proofpulse_provider_config_v1';

function parseEnvBool(val: unknown, fallback: boolean): boolean {
  if (typeof val !== 'string') return fallback;
  const normalized = val.trim().toLowerCase();
  if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
  return fallback;
}

export function getInitialProviderConfig(): ProviderConfig {
  const envDelphi = parseEnvBool(import.meta.env.VITE_ENABLE_DELPHI, true);
  const envExternal = parseEnvBool(import.meta.env.VITE_ENABLE_EXTERNAL_MARKETS, true);

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ProviderConfig>;
      const enableDelphi = typeof parsed.enableDelphi === 'boolean' ? parsed.enableDelphi : envDelphi;
      const enableExternalMarkets =
        typeof parsed.enableExternalMarkets === 'boolean'
          ? parsed.enableExternalMarkets
          : envExternal;

      // Ensure at least one provider group remains enabled
      if (!enableDelphi && !enableExternalMarkets) {
        return { enableDelphi: true, enableExternalMarkets: false };
      }
      return { enableDelphi, enableExternalMarkets };
    }
  } catch {
    // ignore storage errors
  }

  if (!envDelphi && !envExternal) {
    return { enableDelphi: true, enableExternalMarkets: false };
  }
  return { enableDelphi: envDelphi, enableExternalMarkets: envExternal };
}

export function saveProviderConfig(config: ProviderConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}
