import { describe, expect, it } from 'vitest';
import { FIFA, pitchMarkings } from './pitchMarkings';

describe('marcações FIFA (105 × 68 m)', () => {
  const m = pitchMarkings();

  it('medidas da Regra 1', () => {
    expect(FIFA.penaltyWidth).toBeCloseTo(FIFA.penaltyDepth * 2 + FIFA.goalWidth);
    expect(FIFA.goalAreaWidth).toBeCloseTo(FIFA.goalAreaDepth * 2 + FIFA.goalWidth);
  });

  it('tudo dentro do campo', () => {
    for (const k of m) {
      if (k.kind === 'line') {
        for (const x of [k.x1, k.x2]) expect(Math.abs(x)).toBeLessThanOrEqual(52.5);
        for (const z of [k.z1, k.z2]) expect(Math.abs(z)).toBeLessThanOrEqual(34);
      }
    }
  });

  it('marcas do pênalti a 11 m e círculo central de 9,15 m', () => {
    const spots = m.filter((k) => k.kind === 'spot');
    expect(spots.map((s) => (s.kind === 'spot' ? Math.abs(s.cx) : 0)).sort()).toEqual([
      0, 41.5, 41.5,
    ]);
    const circle = m.find((k) => k.kind === 'arc' && k.cx === 0 && k.a1 - k.a0 > 6);
    expect(circle && circle.kind === 'arc' && circle.r + FIFA.line / 2).toBeCloseTo(9.15);
  });

  it('meia-lua só fora da grande área', () => {
    for (const k of m) {
      if (k.kind !== 'arc' || Math.abs(k.cx) !== 41.5) continue;
      for (const a of [k.a0, k.a1]) {
        const x = Math.abs(k.cx + k.r * Math.cos(a));
        expect(x).toBeCloseTo(52.5 - 16.5, 0);
      }
    }
  });

  it('quatro arcos de escanteio de 1 m e área técnica tracejada', () => {
    const corners = m.filter((k) => k.kind === 'arc' && Math.abs(k.r - 0.94) < 0.01);
    expect(corners).toHaveLength(4);
    const withBench = pitchMarkings({ z: -38, x: [-11, 11], halfWidth: 4.5 });
    expect(withBench.filter((k) => k.kind === 'line' && k.dashed)).toHaveLength(6);
  });
});
