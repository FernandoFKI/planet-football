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

/**
 * Celular de verdade (não tablet): tela estreita, ou toque com o lado menor
 * abaixo de 600 px. Tablet abre no globo, como o computador.
 */
export function isPhone(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(max-width: 640px)').matches) return true;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const shortSide = Math.min(window.screen?.width ?? 9999, window.screen?.height ?? 9999);
  return coarse && shortSide < 600;
}

/** Escolha salva no navegador: true (leve), false (3D) ou null (nunca escolheu). */
export function readSavedLite(): boolean | null {
  try {
    const v = localStorage.getItem(LITE_KEY);
    return v === '1' ? true : v === '0' ? false : null;
  } catch {
    return null;
  }
}

/**
 * Decide se o site abre no modo leve (sem 3D). Ordem:
 * 1. sem WebGL não tem jeito: leve;
 * 2. ?lite=1 ou ?lite=0 na URL mandam (bom para testar e para links);
 * 3. depois vale o que a pessoa escolheu antes (pf:lite);
 * 4. sem escolha, celular começa leve e computador (e tablet) no globo.
 */
export function liteByDefault(
  device: { phone: boolean; webgl: boolean },
  saved: boolean | null,
  search = '',
): boolean {
  if (!device.webgl) return true;
  const param = new URLSearchParams(search).get('lite');
  if (param === '1') return true;
  if (param === '0') return false;
  if (saved !== null) return saved;
  return device.phone;
}

/** Preferência "modo leve" do usuário (sem 3D). Tolera armazenamento bloqueado. */
export function readLitePreference(
  search = typeof location !== 'undefined' ? location.search : '',
) {
  const param = new URLSearchParams(search).get('lite');
  if (param !== null) return param !== '0';
  return readSavedLite() ?? false;
}

export function saveLitePreference(lite: boolean) {
  try {
    localStorage.setItem(LITE_KEY, lite ? '1' : '0');
  } catch {
    /* armazenamento indisponível: vale só nesta visita */
  }
}
