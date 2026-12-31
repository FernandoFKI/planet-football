import { describe, expect, it } from 'vitest';
import { buildCrowd } from './crowd';
import { seatSlots, stadiumLayout } from './layout';
import { stadiumSpec } from './stadiumSpec';

const spec = stadiumSpec({
  name: 'Estádio Municipal',
  capacity: 50_000,
  stadiumType: 'LARGE',
  hasRoof: false,
  colors: { primary: '#000000', secondary: '#FFFFFF' },
});
const layout = stadiumLayout(spec);

describe('torcida', () => {
  it('é sempre a mesma torcida, com lotação parecida com a pedida', () => {
    const a = buildCrowd(spec, layout, { occupancy: 0.75 });
    expect(buildCrowd(spec, layout, { occupancy: 0.75 })).toEqual(a);
    const total = seatSlots(layout).count;
    // só os lugares em volta da câmera da vista "arquibancada" ficam de fora
    expect(a.fans.length + a.empty.length).toBeLessThan(total);
    expect(a.fans.length + a.empty.length).toBeGreaterThan(total - 120);
    expect(a.fans.length / total).toBeGreaterThan(0.7);
    expect(a.fans.length / total).toBeLessThan(0.8);
  });

  it('a camisa contrasta com a cadeira do anel', () => {
    const { fans } = buildCrowd(spec, layout);
    const inClub = fans.filter((f) => f.color === '#000000' || f.color === '#FFFFFF').length;
    expect(inClub / fans.length).toBeGreaterThan(0.6);
  });
});
