/**
 * Céu e luz do estádio em tela cheia: dia, fim de tarde e noite. Cores fixas de
 * verdade (céu, sol, refletores), as mesmas nos dois temas do site.
 */
export type TimeOfDay = 'day' | 'dusk' | 'night';

export const TIME_LABELS: Record<TimeOfDay, string> = {
  day: 'Dia',
  dusk: 'Fim de tarde',
  night: 'Noite',
};

export interface Atmosphere {
  sky: { top: string; horizon: string; ground: string };
  /** Brilho em volta do sol no céu (fim de tarde). */
  glow: { color: string; strength: number } | null;
  fog: { color: string; near: number; far: number };
  sun: { position: [number, number, number]; color: string; intensity: number } | null;
  hemi: { sky: string; ground: string; intensity: number };
  ambient: number;
  /** 0 = refletores apagados; 1 = acesos com força total. */
  floodlights: number;
  stars: boolean;
  /** Fundo em CSS enquanto o 3D carrega (o mesmo do céu). */
  css: string;
  /** Interface por cima: clara ou escura. */
  tone: 'light' | 'dark';
}

export const ATMOSPHERE: Record<TimeOfDay, Atmosphere> = {
  day: {
    sky: { top: '#6FA6D6', horizon: '#DCE8EE', ground: '#C9D3CF' },
    glow: null,
    fog: { color: '#DCE6EA', near: 40, far: 135 },
    sun: { position: [14, 22, 9], color: '#FFF6E8', intensity: 2.1 },
    hemi: { sky: '#EEF4F8', ground: '#8C9A80', intensity: 1.05 },
    ambient: 0.1,
    floodlights: 0,
    stars: false,
    css: 'linear-gradient(180deg,#8DB6DB 0%,#DCE8EE 60%,#E7ECEA 100%)',
    tone: 'light',
  },
  dusk: {
    sky: { top: '#34477A', horizon: '#F0A672', ground: '#5E5560' },
    glow: { color: '#FFC27A', strength: 0.75 },
    fog: { color: '#B59A9A', near: 35, far: 125 },
    // sol baixo e quente contra a luz fria do céu: sombras longas e contraste
    sun: { position: [-26, 5.5, 12], color: '#FFAE66', intensity: 1.7 },
    hemi: { sky: '#A9B2D6', ground: '#3E3A4A', intensity: 0.55 },
    ambient: 0.12,
    floodlights: 0.55,
    stars: false,
    css: 'linear-gradient(180deg,#3C4F7A 0%,#B97C7A 55%,#F2A86C 100%)',
    tone: 'dark',
  },
  night: {
    sky: { top: '#060D16', horizon: '#1E3246', ground: '#0E1720' },
    glow: null,
    fog: { color: '#162636', near: 35, far: 120 },
    sun: null,
    hemi: { sky: '#2C4257', ground: '#0E1720', intensity: 0.38 },
    ambient: 0.16,
    floodlights: 1,
    stars: true,
    css: 'linear-gradient(180deg,#0B1620 0%,#1C2F40 70%,#2A4053 100%)',
    tone: 'dark',
  },
};
