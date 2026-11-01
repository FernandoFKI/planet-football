import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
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

interface Display {
  tier: Tier;
  quality: GlobeQuality;
  webgl: boolean;
  /** 3D desligado (sem WebGL ou por escolha do usuário). */
  lite: boolean;
  reducedMotion: boolean;
  setLite: (lite: boolean) => void;
}

const DisplayContext = createContext<Display | null>(null);

export function DisplayProvider({ children }: { children: ReactNode }) {
  const [device] = useState(readDevice);
  const [webgl] = useState(supportsWebGL);
  const [litePref, setLitePref] = useState(readLitePreference);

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
    };
  }, [device, webgl, litePref]);

  return <DisplayContext.Provider value={value}>{children}</DisplayContext.Provider>;
}

export function useDisplay(): Display {
  const ctx = useContext(DisplayContext);
  if (!ctx) throw new Error('useDisplay fora do DisplayProvider');
  return ctx;
}
