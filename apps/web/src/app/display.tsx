import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  GLOBE_QUALITY,
  readDevice,
  readLitePreference,
  saveLitePreference,
  supportsWebGL,
  tierFor,
  type GlobeQuality,
  type Tier,
} from '../utils/device';
import {
  applyTheme,
  darkQuery,
  readThemeChoice,
  resolveTheme,
  saveThemeChoice,
  type ThemeChoice,
} from '../utils/theme';

interface Display {
  tier: Tier;
  quality: GlobeQuality;
  webgl: boolean;
  /** 3D desligado (sem WebGL ou por escolha do usuário). */
  lite: boolean;
  reducedMotion: boolean;
  setLite: (lite: boolean) => void;
  /** Escolha do usuário (sistema, claro, escuro). */
  theme: ThemeChoice;
  setTheme: (theme: ThemeChoice) => void;
  /** Tema escuro em uso agora (escolha ou sistema). */
  dark: boolean;
}

const DisplayContext = createContext<Display | null>(null);

export function DisplayProvider({ children }: { children: ReactNode }) {
  const [device] = useState(readDevice);
  const [webgl] = useState(supportsWebGL);
  const [litePref, setLitePref] = useState(readLitePreference);
  const [theme, setThemeState] = useState(readThemeChoice);
  const [systemDark, setSystemDark] = useState(() => !!darkQuery()?.matches);
  const dark = resolveTheme(theme, systemDark);

  // Acompanha o sistema (ex.: troca automática ao anoitecer) enquanto a escolha for "sistema".
  useEffect(() => {
    const q = darkQuery();
    if (!q) return;
    const onChange = () => setSystemDark(q.matches);
    q.addEventListener('change', onChange);
    return () => q.removeEventListener('change', onChange);
  }, []);

  useEffect(() => applyTheme(dark), [dark]);

  const value = useMemo<Display>(() => {
    const tier = tierFor(device);
    return {
      tier,
      quality: GLOBE_QUALITY[tier],
      webgl,
      lite: !webgl || litePref,
      reducedMotion: device.reducedMotion,
      setLite: (lite) => {
        saveLitePreference(lite);
        setLitePref(lite);
      },
      theme,
      setTheme: (next) => {
        saveThemeChoice(next);
        setThemeState(next);
      },
      dark,
    };
  }, [device, webgl, litePref, theme, dark]);

  return <DisplayContext.Provider value={value}>{children}</DisplayContext.Provider>;
}

export function useDisplay(): Display {
  const ctx = useContext(DisplayContext);
  if (!ctx) throw new Error('useDisplay fora do DisplayProvider');
  return ctx;
}
