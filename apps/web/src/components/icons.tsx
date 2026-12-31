/** Ícones desenhados à mão em SVG (traço de 1,6 px, cantos arredondados). */
import type { SVGProps } from 'react';

const base = (p: SVGProps<SVGSVGElement>) => ({
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...p,
});

export const CloseIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const BackIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M14.5 6.5L9 12l5.5 5.5" />
  </svg>
);

export const SearchIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M16 16l4 4" />
  </svg>
);

export const ChevronRight = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M9.5 6.5L15 12l-5.5 5.5" />
  </svg>
);

/** Marca: globo com um meridiano e o alfinete. */
export const Mark = (p: SVGProps<SVGSVGElement>) => (
  <svg width={26} height={26} viewBox="0 0 26 26" aria-hidden {...p}>
    <circle cx="12" cy="13" r="10" fill="#5E89AC" />
    <ellipse
      cx="12"
      cy="13"
      rx="4.2"
      ry="10"
      fill="none"
      stroke="#fff"
      strokeWidth="1.3"
      opacity=".85"
    />
    <path d="M2 13h20" stroke="#fff" strokeWidth="1.3" opacity=".85" />
    <path
      d="M19.5 14.5s-4-4.3-4-7.1a4 4 0 0 1 8 0c0 2.8-4 7.1-4 7.1z"
      fill="#D2452F"
      stroke="#fff"
      strokeWidth="1.2"
    />
    <circle cx="19.5" cy="7.4" r="1.4" fill="#fff" />
  </svg>
);

/** Bola (gol). */
export const BallIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg width={16} height={16} viewBox="0 0 16 16" aria-hidden {...p}>
    <circle cx="8" cy="8" r="7" fill="#fff" stroke="#16232D" strokeWidth="1.2" />
    <path d="M8 4.6l2.6 1.9-1 3H6.4l-1-3z" fill="#16232D" />
    <path
      d="M8 1v3.6M10.6 6.5l3.6-1M9.6 9.5l2.2 3.2M6.4 9.5l-2.2 3.2M5.4 6.5l-3.6-1"
      stroke="#16232D"
      strokeWidth=".9"
    />
  </svg>
);

export const CardIcon = ({ color, second }: { color: string; second?: string }) => (
  <span className="relative inline-block h-4 w-3" aria-hidden>
    {second && (
      <span
        className="absolute left-1 top-0 h-3.5 w-2.5 rotate-12 rounded-[2px]"
        style={{ background: second }}
      />
    )}
    <span
      className="absolute left-0 top-0.5 h-3.5 w-2.5 rounded-[2px] shadow-sm"
      style={{ background: color }}
    />
  </span>
);

export const SubIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base({ width: 16, height: 16, ...p })}>
    <path d="M7 4v13M3.5 13.5L7 17l3.5-3.5" stroke="rgb(var(--pf-pin))" />
    <path d="M17 20V7M13.5 10.5L17 7l3.5 3.5" stroke="rgb(var(--pf-good))" />
  </svg>
);

export const ExpandIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M14 5h5v5M10 19H5v-5M19 5l-6 6M5 19l6-6" />
  </svg>
);

export const StarIcon = ({ filled, ...p }: SVGProps<SVGSVGElement> & { filled?: boolean }) => (
  <svg {...base(p)} fill={filled ? 'currentColor' : 'none'}>
    <path d="M12 4.5l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 9.8l5-.7z" />
  </svg>
);

export const ShareIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M12 15V4M8 8l4-4 4 4M6 12v6.5A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V12" />
  </svg>
);

/** Ajustes: dois controles deslizantes. */
export const OptionsIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M4 8h9M17 8h3M4 16h3M11 16h9" />
    <circle cx="15" cy="8" r="2" />
    <circle cx="9" cy="16" r="2" />
  </svg>
);

// ---------- barra de baixo (celular) ----------

export const HomeIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base({ width: 22, height: 22, ...p })}>
    <path d="M4 10.5L12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />
  </svg>
);

/** Jogos: bola desenhada só com traço (o BallIcon é cheio, para lances). */
export const MatchesIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base({ width: 22, height: 22, ...p })}>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 8.2l3 2.2-1.1 3.5h-3.8L9 10.4z" />
    <path d="M12 4v4.2M15 10.4l4-1.3M13.9 13.9l2.4 3.4M10.1 13.9l-2.4 3.4M9 10.4L5 9.1" />
  </svg>
);

export const TableIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base({ width: 22, height: 22, ...p })}>
    <rect x="4" y="4.5" width="16" height="15" rx="2" />
    <path d="M4 9.5h16M4 14.5h16M9 4.5v15" />
  </svg>
);

export const GlobeIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base({ width: 22, height: 22, ...p })}>
    <circle cx="12" cy="12" r="8" />
    <ellipse cx="12" cy="12" rx="3.4" ry="8" />
    <path d="M4 12h16M5.5 7.5h13M5.5 16.5h13" />
  </svg>
);

/** Minijogos: um controle simples. */
export const GameIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base({ width: 22, height: 22, ...p })}>
    <path d="M7.5 8h9a4 4 0 0 1 3.9 4.9l-.8 3.4a2 2 0 0 1-3.4.9L14.5 15h-5l-1.7 2.2a2 2 0 0 1-3.4-.9l-.8-3.4A4 4 0 0 1 7.5 8z" />
    <path d="M8.5 10.5v3M7 12h3" />
    <circle cx="15.5" cy="11" r=".6" fill="currentColor" />
    <circle cx="17" cy="12.8" r=".6" fill="currentColor" />
  </svg>
);

/** Planeta em 3D: globo com seta girando. */
export const Globe3dIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="6.5" />
    <ellipse cx="12" cy="12" rx="2.6" ry="6.5" />
    <path d="M3 9.5a10 10 0 0 1 3-4.2M21 14.5a10 10 0 0 1-3 4.2M18 18.7l.2-2.6 2.5.4" />
  </svg>
);
