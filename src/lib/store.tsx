import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from './api';
import type { Settings } from './types';

interface AppContextValue {
  settings: Settings | null;
  businessName: string;
  cashOpen: boolean;
  cashExpectedCents: number;
  loading: boolean;
  refresh: () => Promise<void>;
  refreshCash: () => Promise<void>;
}

const AppContext = createContext<AppContextValue>({
  settings: null,
  businessName: 'Mi negocio',
  cashOpen: false,
  cashExpectedCents: 0,
  loading: true,
  refresh: async () => {},
  refreshCash: async () => {},
});

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [cash, setCash] = useState({ open: false, expectedCents: 0 });
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const [nextSettings, nextCash] = await Promise.all([api.settings(), api.cash()]);
    setSettings(nextSettings);
    setCash({ open: Boolean(nextCash.session), expectedCents: nextCash.summary.expectedCents });
    setLoading(false);
  }, []);

  const refreshCash = useCallback(async () => {
    const nextCash = await api.cash();
    setCash({ open: Boolean(nextCash.session), expectedCents: nextCash.summary.expectedCents });
  }, []);

  useEffect(() => {
    refresh().catch(() => setLoading(false));
  }, [refresh]);

  const value = useMemo<AppContextValue>(
    () => ({
      settings,
      businessName: settings?.business.name ?? 'Mi negocio',
      cashOpen: cash.open,
      cashExpectedCents: cash.expectedCents,
      loading,
      refresh,
      refreshCash,
    }),
    [settings, cash, loading, refresh, refreshCash],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  return useContext(AppContext);
}
