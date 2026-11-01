import type { StadiumType } from '@pf/shared';
import { luminance } from '../../utils/color';

export { luminance };

/**
 * Parâmetros do estádio procedural (ARCHITECTURE.md §13).
 * Unidade: 1 = 10 m. O campo tem 10,5 × 6,8 (105 m × 68 m).
 */
export interface StadiumSpec {
  tiers: number;
  /** Profundidade de cada anel de arquibancada. */
  tierDepth: number;
  /** Altura de cada anel. */
  tierHeight: number;
  /** Raio dos cantos: maior = mais oval. */
  cornerRadius: number;
  roof: boolean;
  seat: string;
  accent: string;
}

export const PITCH = { length: 10.5, width: 6.8, margin: 0.9 };

const BY_TYPE: Record<StadiumType, Omit<StadiumSpec, 'roof' | 'seat' | 'accent'>> = {
  SMALL: { tiers: 1, tierDepth: 1.6, tierHeight: 0.9, cornerRadius: 0.6 },
  MEDIUM: { tiers: 2, tierDepth: 1.5, tierHeight: 0.8, cornerRadius: 1.4 },
  LARGE: { tiers: 2, tierDepth: 2.0, tierHeight: 1.0, cornerRadius: 2.4 },
  ARENA: { tiers: 3, tierDepth: 1.8, tierHeight: 0.95, cornerRadius: 3.2 },
};

const FALLBACK_SEAT = '#5E89AC';

export function stadiumSpec(
  type: StadiumType,
  hasRoof: boolean,
  colors: { primary: string | null; secondary: string | null },
): StadiumSpec {
  const base = BY_TYPE[type];
  // Cadeiras brancas somem no fundo claro: troca pela cor secundária.
  const primary = colors.primary ?? FALLBACK_SEAT;
  const secondary = colors.secondary ?? '#5E89AC';
  const seat = luminance(primary) > 0.8 && luminance(secondary) < 0.8 ? secondary : primary;
  const accent = seat === primary ? secondary : primary;
  return { ...base, roof: hasRoof || type === 'ARENA', seat, accent };
}
