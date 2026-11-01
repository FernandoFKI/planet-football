/**
 * Perfil do aparelho (ARCHITECTURE.md §13, mobile). Decide a qualidade do 3D
 * e se o 3D roda. Funções puras recebem o ambiente para poderem ser testadas.
 */

export type Tier = 'high' | 'low';

export interface DeviceInfo {
  /** Tela pequena ou toque como entrada principal. */
  mobile: boolean;
  cores: number;
  /** GB, quando o navegador informa (Chrome). */
  memory: number | null;
  /** Usuário pediu menos movimento no sistema. */
  reducedMotion: boolean;
}

export function readDevice(): DeviceInfo {
  if (typeof window === 'undefined')
    return { mobile: false, cores: 8, memory: null, reducedMotion: false };
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    mobile:
      window.matchMedia('(pointer: coarse)').matches ||
      window.matchMedia('(max-width: 640px)').matches,
    cores: nav.hardwareConcurrency || 4,
    memory: nav.deviceMemory ?? null,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
}

export function tierFor(d: DeviceInfo): Tier {
  if (d.mobile) return 'low';
  if (d.cores <= 4) return 'low';
  if (d.memory !== null && d.memory <= 4) return 'low';
  return 'high';
}

/** Parâmetros do globo por perfil. */
export interface GlobeQuality {
  textureWidth: number;
  regionPxPerDeg: number;
  sphereSegments: number;
  /** Sombras no estádio em tela cheia. */
  shadows: boolean;
  dpr: [number, number];
  antialias: boolean;
}

export const GLOBE_QUALITY: Record<Tier, GlobeQuality> = {
  high: {
    textureWidth: 4096,
    regionPxPerDeg: 48,
    sphereSegments: 128,
    shadows: true,
    dpr: [1, 2],
    antialias: true,
  },
  low: {
    textureWidth: 2048,
    regionPxPerDeg: 24,
    sphereSegments: 64,
    shadows: false,
    dpr: [1, 1.5],
    antialias: false,
  },
};

/** O navegador consegue criar um contexto WebGL? */
export function supportsWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

const LITE_KEY = 'pf:lite';

/** Preferência "modo leve" do usuário (sem 3D). Tolera armazenamento bloqueado. */
export function readLitePreference(
  search = typeof location !== 'undefined' ? location.search : '',
) {
  const param = new URLSearchParams(search).get('lite');
  if (param !== null) return param !== '0';
  try {
    return localStorage.getItem(LITE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveLitePreference(lite: boolean) {
  try {
    localStorage.setItem(LITE_KEY, lite ? '1' : '0');
  } catch {
    /* armazenamento indisponível: vale só nesta visita */
  }
}
