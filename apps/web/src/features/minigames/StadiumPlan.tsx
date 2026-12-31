import type { StadiumType } from '@pf/shared';

/** Anéis de arquibancada por porte (como no estádio 3D procedural). */
const RINGS: Record<StadiumType, number> = { SMALL: 1, MEDIUM: 2, LARGE: 3, ARENA: 3 };

/**
 * Planta do estádio vista de cima, desenhada na hora: gramado, arquibancadas nas
 * cores do clube da casa (anéis alternando as duas cores) e, se houver, a
 * cobertura. É a pista do quiz: o nome só aparece depois da resposta.
 */
export function StadiumPlan({
  type,
  roof,
  primary,
  secondary,
  label,
}: {
  type: StadiumType;
  roof: boolean;
  primary: string | null;
  secondary: string | null;
  /** Descrição para leitor de tela (o desenho em si é a pista visual). */
  label: string;
}) {
  const rings = RINGS[type];
  const a = primary ?? '#7A8791';
  const b = secondary && secondary.toLowerCase() !== a.toLowerCase() ? secondary : '#C9D1D6';
  // estádio pequeno: duas arquibancadas retas; os maiores fecham o anel
  const closed = type !== 'SMALL';
  const pitch = { w: 120, h: 78 };
  const ring = 14;
  const W = pitch.w + 2 * ring * rings + 24;
  const H = pitch.h + 2 * ring * rings + 24;
  const cx = W / 2;
  const cy = H / 2;
  const round = type === 'ARENA' || type === 'LARGE' ? 0.55 : 0.2;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={label}
      className="mx-auto block w-full max-w-[22rem]"
    >
      {Array.from({ length: rings }, (_, i) => {
        const k = rings - i; // de fora para dentro
        const w = pitch.w + 2 * ring * k;
        const h = pitch.h + 2 * ring * k;
        const fill = k % 2 ? a : b;
        return closed ? (
          <rect
            key={k}
            x={cx - w / 2}
            y={cy - h / 2}
            width={w}
            height={h}
            rx={(h / 2) * round}
            fill={fill}
            stroke="rgb(var(--pf-line))"
            strokeWidth={1}
          />
        ) : (
          <g key={k} fill={fill} stroke="rgb(var(--pf-line))" strokeWidth={1}>
            <rect
              x={cx - w / 2 + ring}
              y={cy - h / 2}
              width={w - 2 * ring}
              height={ring * k}
              rx={3}
            />
            <rect
              x={cx - w / 2 + ring}
              y={cy + h / 2 - ring * k}
              width={w - 2 * ring}
              height={ring * k}
              rx={3}
            />
          </g>
        );
      })}
      {roof && closed && (
        <rect
          x={cx - (pitch.w + 2 * ring * rings) / 2 + 4}
          y={cy - (pitch.h + 2 * ring * rings) / 2 + 4}
          width={pitch.w + 2 * ring * rings - 8}
          height={pitch.h + 2 * ring * rings - 8}
          rx={((pitch.h + 2 * ring * rings) / 2) * round}
          fill="none"
          stroke="rgb(var(--pf-card))"
          strokeOpacity={0.55}
          strokeWidth={ring * 0.9}
        />
      )}
      {/* gramado: cor fixa de verdade, com faixas e marcações */}
      <rect
        x={cx - pitch.w / 2}
        y={cy - pitch.h / 2}
        width={pitch.w}
        height={pitch.h}
        fill="#3F8A4E"
      />
      {Array.from({ length: 6 }, (_, i) => (
        <rect
          key={i}
          x={cx - pitch.w / 2 + (i * pitch.w) / 6}
          y={cy - pitch.h / 2}
          width={pitch.w / 12}
          height={pitch.h}
          fill="#47965A"
        />
      ))}
      <g fill="none" stroke="#E8F2EA" strokeWidth={1.2}>
        <rect
          x={cx - pitch.w / 2 + 4}
          y={cy - pitch.h / 2 + 4}
          width={pitch.w - 8}
          height={pitch.h - 8}
        />
        <line x1={cx} y1={cy - pitch.h / 2 + 4} x2={cx} y2={cy + pitch.h / 2 - 4} />
        <circle cx={cx} cy={cy} r={10} />
        <rect x={cx - pitch.w / 2 + 4} y={cy - 16} width={16} height={32} />
        <rect x={cx + pitch.w / 2 - 20} y={cy - 16} width={16} height={32} />
      </g>
    </svg>
  );
}
