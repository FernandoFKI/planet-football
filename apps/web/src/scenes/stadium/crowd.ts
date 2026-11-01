import { PITCH, type StadiumSpec } from './stadiumSpec';

/** Fileiras por anel (o mesmo do GenericStadium). */
export const ROWS_PER_TIER = 4;

/** Distância entre torcedores na fileira (1 = 10 m → 0,065 = 65 cm). */
const SEAT_SPACING = 0.065;

/**
 * Pontos ao longo de um retângulo de cantos arredondados (centro na origem),
 * igualmente espaçados. Devolve [x, z, ângulo para o centro do campo].
 */
export function roundedRectPoints(w: number, h: number, r: number, spacing: number) {
  const rr = Math.min(r, w / 2, h / 2);
  const sw = w - 2 * rr;
  const sh = h - 2 * rr;
  const arc = (Math.PI / 2) * rr;
  // contorno no sentido anti-horário, começando pelo lado de baixo (z = -h/2)
  const segments: { length: number; at: (d: number) => [number, number] }[] = [
    { length: sw, at: (d) => [-sw / 2 + d, -h / 2] },
    { length: arc, at: (d) => corner(sw / 2, -sh / 2, -Math.PI / 2 + d / rr) },
    { length: sh, at: (d) => [w / 2, -sh / 2 + d] },
    { length: arc, at: (d) => corner(sw / 2, sh / 2, d / rr) },
    { length: sw, at: (d) => [sw / 2 - d, h / 2] },
    { length: arc, at: (d) => corner(-sw / 2, sh / 2, Math.PI / 2 + d / rr) },
    { length: sh, at: (d) => [-w / 2, sh / 2 - d] },
    { length: arc, at: (d) => corner(-sw / 2, -sh / 2, Math.PI + d / rr) },
  ];
  function corner(cx: number, cz: number, a: number): [number, number] {
    return [cx + rr * Math.cos(a), cz + rr * Math.sin(a)];
  }
  const perimeter = segments.reduce((sum, seg) => sum + seg.length, 0);
  const n = Math.max(4, Math.floor(perimeter / spacing));
  const out: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    let d = (i / n) * perimeter;
    let seg = segments[0];
    for (const candidate of segments) {
      seg = candidate;
      if (d < candidate.length) break;
      d -= candidate.length;
    }
    const [x, z] = seg.at(Math.min(d, seg.length));
    out.push([x, z, Math.atan2(-x, -z)]);
  }
  return out;
}

/** Gerador pseudoaleatório com semente: a mesma torcida a cada visita. */
export function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export interface Fan {
  x: number;
  y: number;
  z: number;
  rot: number;
  color: string;
  skin: string;
}

const NEUTRALS = ['#E8E4DC', '#2B2F33', '#7A8A99', '#C9B79C'];
const SKIN = ['#F1C9A5', '#D9A47C', '#B57B55', '#8A5A3C', '#5E3C28'];

/**
 * Torcedores sentados nas fileiras, nas cores do clube da casa (com um pouco de
 * roupa neutra no meio). `occupancy` = fração das cadeiras ocupadas.
 */
export function buildCrowd(spec: StadiumSpec, occupancy = 0.78, seed = 7): Fan[] {
  const rand = seeded(seed);
  const innerW = PITCH.length + PITCH.margin * 2;
  const innerH = PITCH.width + PITCH.margin * 2;
  const step = spec.tierDepth / ROWS_PER_TIER;
  const fans: Fan[] = [];
  for (let i = 0; i < spec.tiers; i++) {
    // a camisa contrasta com a cadeira do anel, senão a torcida some
    const chair = i % 2 === 0 ? spec.seat : spec.accent;
    const other = i % 2 === 0 ? spec.accent : spec.seat;
    for (let j = 0; j < ROWS_PER_TIER; j++) {
      // meio do degrau, em cima dele
      const offset = i * spec.tierDepth + j * step + step * 0.55;
      const top = spec.tierHeight * i + (spec.tierHeight * (j + 1)) / ROWS_PER_TIER;
      for (const [x, z, rot] of roundedRectPoints(
        innerW + offset * 2,
        innerH + offset * 2,
        spec.cornerRadius + offset,
        SEAT_SPACING,
      )) {
        if (rand() > occupancy) continue;
        const r = rand();
        const color =
          r < 0.5 ? other : r < 0.75 ? chair : NEUTRALS[Math.floor(rand() * NEUTRALS.length)];
        const skin = SKIN[Math.floor(rand() * SKIN.length)];
        fans.push({ x, y: top, z, rot, color, skin });
      }
    }
  }
  return fans;
}
