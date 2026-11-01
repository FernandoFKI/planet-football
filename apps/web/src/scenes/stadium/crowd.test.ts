import { describe, expect, it } from 'vitest';
import { buildCrowd, roundedRectPoints } from './crowd';
import { stadiumSpec } from './stadiumSpec';

describe('torcida', () => {
  it('pontos espaçados no contorno e virados para o centro', () => {
    const pts = roundedRectPoints(10, 6, 1, 0.5);
    expect(pts.length).toBeGreaterThan(50);
    for (const [x, z] of pts) {
      expect(Math.abs(x)).toBeLessThanOrEqual(5.0001);
      expect(Math.abs(z)).toBeLessThanOrEqual(3.0001);
    }
    // quem está atrás do gol esquerdo olha para +x
    const left = pts.find(([x, z]) => x === -5 && Math.abs(z) < 0.3)!;
    expect(Math.sin(left[2])).toBeGreaterThan(0.9);
  });

  it('é sempre a mesma torcida, com lotação parecida com a pedida', () => {
    const spec = stadiumSpec('LARGE', false, { primary: '#000000', secondary: '#FFFFFF' });
    const a = buildCrowd(spec, 0.75);
    expect(buildCrowd(spec, 0.75)).toEqual(a);
    const full = buildCrowd(spec, 1).length;
    expect(a.length / full).toBeGreaterThan(0.7);
    expect(a.length / full).toBeLessThan(0.8);
  });
});
