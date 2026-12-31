import { seatSlots, type StadiumLayout } from './layout';
import { seeded } from './random';
import { shadeHex, type StadiumSpec } from './stadiumSpec';

export { seeded };

export interface Fan {
  x: number;
  y: number;
  z: number;
  rot: number;
  color: string;
  skin: string;
}

export interface Seat {
  x: number;
  y: number;
  z: number;
  rot: number;
  color: string;
}

const NEUTRALS = ['#E8E4DC', '#2B2F33', '#7A8A99', '#C9B79C'];
const SKIN = ['#F1C9A5', '#D9A47C', '#B57B55', '#8A5A3C', '#5E3C28'];

/**
 * Torcedores sentados nas cadeiras, nas cores do clube da casa (com um pouco
 * de roupa neutra), e as cadeiras que sobram vazias. `occupancy` = fração
 * ocupada. Semente fixa: a mesma torcida a cada visita.
 */
export function buildCrowd(
  spec: StadiumSpec,
  layout: StadiumLayout,
  { occupancy = 0.78, spacing = 0.075, seed = 7 } = {},
) {
  const rand = seeded(seed);
  const slots = seatSlots(layout, spacing);
  const fans: Fan[] = [];
  const empty: Seat[] = [];
  const { seat, accent } = spec.colors;
  const [ex, , ez] = layout.standsEye;
  for (let i = 0; i < slots.count; i++) {
    const [x, y, z, rot, tier] = slots.data.subarray(i * 5, i * 5 + 5);
    // lugar livre em volta da câmera da vista "arquibancada"
    if (Math.hypot(x - ex, z - ez) < 0.2) continue;
    // a camisa contrasta com a cadeira do anel, senão a torcida some
    const chair = tier % 2 === 0 ? seat : accent;
    const other = tier % 2 === 0 ? accent : seat;
    if (rand() > occupancy) {
      // cadeiras em dois tons, como os setores de verdade
      empty.push({ x, y, z, rot, color: rand() < 0.85 ? chair : shadeHex(chair, 0.18) });
      continue;
    }
    const r = rand();
    const color =
      r < 0.5 ? other : r < 0.75 ? chair : NEUTRALS[Math.floor(rand() * NEUTRALS.length)];
    const skin = SKIN[Math.floor(rand() * SKIN.length)];
    fans.push({ x, y, z, rot, color, skin });
  }
  return { fans, empty };
}
