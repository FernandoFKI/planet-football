/**
 * Marcações do campo pela Regra 1 da IFAB/FIFA, em metros, para um campo de
 * 105 m × 68 m. Linhas de 12 cm, por dentro da área que delimitam.
 */
export const FIFA = {
  length: 105,
  width: 68,
  line: 0.12,
  centerCircle: 9.15,
  penaltyDepth: 16.5,
  /** 16,5 m de cada poste: 16,5 × 2 + 7,32. */
  penaltyWidth: 40.32,
  goalAreaDepth: 5.5,
  goalAreaWidth: 18.32,
  penaltyMark: 11,
  penaltyArc: 9.15,
  cornerArc: 1,
  goalWidth: 7.32,
  goalHeight: 2.44,
  /** Diâmetro da marca do pênalti e do centro (até 22 cm na prática). */
  spot: 0.22,
} as const;

export type Marking =
  | { kind: 'line'; x1: number; z1: number; x2: number; z2: number; dashed?: boolean }
  | { kind: 'arc'; cx: number; cz: number; r: number; a0: number; a1: number }
  | { kind: 'spot'; cx: number; cz: number; r: number };

/**
 * Linhas centradas meia largura para dentro da borda. `benchZ` (m, negativo):
 * frente dos bancos de reservas; desenha a área técnica tracejada (1 m da linha
 * lateral, 1 m além de cada lado do banco), centrada em `benchX` (m).
 */
export function pitchMarkings(bench?: { z: number; x: number[]; halfWidth: number }): Marking[] {
  const L = FIFA.length / 2;
  const W = FIFA.width / 2;
  const h = FIFA.line / 2;
  const out: Marking[] = [];
  const line = (x1: number, z1: number, x2: number, z2: number, dashed = false) =>
    out.push({ kind: 'line', x1, z1, x2, z2, dashed });

  // contorno e meio-campo
  line(-L, -W + h, L, -W + h);
  line(-L, W - h, L, W - h);
  line(-L + h, -W, -L + h, W);
  line(L - h, -W, L - h, W);
  line(0, -W, 0, W);
  out.push({ kind: 'arc', cx: 0, cz: 0, r: FIFA.centerCircle - h, a0: 0, a1: Math.PI * 2 });
  out.push({ kind: 'spot', cx: 0, cz: 0, r: FIFA.spot / 2 });

  for (const s of [-1, 1]) {
    const gx = s * (L - h); // centro da linha de fundo
    const area = (depth: number, width: number) => {
      const x = s * (L - depth + h);
      line(x, -width / 2 + h, x, width / 2 - h);
      line(gx, -width / 2 + h, x, -width / 2 + h);
      line(gx, width / 2 - h, x, width / 2 - h);
    };
    area(FIFA.penaltyDepth, FIFA.penaltyWidth);
    area(FIFA.goalAreaDepth, FIFA.goalAreaWidth);
    const mx = s * (L - FIFA.penaltyMark);
    out.push({ kind: 'spot', cx: mx, cz: 0, r: FIFA.spot / 2 });
    // meia-lua: só o arco fora da grande área
    const reach = Math.acos((FIFA.penaltyDepth - FIFA.penaltyMark) / FIFA.penaltyArc);
    const facing = s > 0 ? Math.PI : 0;
    out.push({
      kind: 'arc',
      cx: mx,
      cz: 0,
      r: FIFA.penaltyArc - h,
      a0: facing - reach,
      a1: facing + reach,
    });
    // escanteios
    for (const t of [-1, 1]) {
      const a0 = Math.atan2(-t, -s);
      out.push({
        kind: 'arc',
        cx: s * L,
        cz: t * W,
        r: FIFA.cornerArc - h,
        a0: a0 - Math.PI / 4,
        a1: a0 + Math.PI / 4,
      });
    }
  }

  if (bench) {
    const front = -W - 1;
    for (const bx of bench.x) {
      const x0 = bx - bench.halfWidth - 1;
      const x1 = bx + bench.halfWidth + 1;
      line(x0, front, x1, front, true);
      line(x0, front, x0, bench.z, true);
      line(x1, front, x1, bench.z, true);
    }
  }
  return out;
}
