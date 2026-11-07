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
