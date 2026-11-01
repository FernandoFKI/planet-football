import { describe, expect, it } from 'vitest';
import { patchLayout, PX_PER_DEG } from './drawCountries';

describe('patchLayout', () => {
  it('cobre a caixa com margem', () => {
    const l = patchLayout([
      [-74, -34],
      [-34, 5],
    ]); // Brasil aproximado
    expect(l.west).toBeCloseTo(-74.6);
    expect(l.width).toBeCloseTo(41.2);
    expect(l.pxWidth).toBe(Math.ceil(41.2 * PX_PER_DEG));
    expect(l.phiStart).toBeCloseTo(((-74.6 + 180) * Math.PI) / 180);
  });

  it('trata caixas que cruzam o antimeridiano', () => {
    const l = patchLayout([
      [27, 41],
      [-169, 82],
    ]); // Rússia aproximada
    expect(l.width).toBeCloseTo(165.2);
    expect(l.west).toBeCloseTo(26.4);
  });

  it('limita a largura a uma volta completa', () => {
    const l = patchLayout([
      [-180, -90],
      [180, -63],
    ]); // Antártida
    expect(l.width).toBe(360);
    expect(l.west).toBe(-180);
  });

  it('respeita o tamanho máximo do canvas em alta resolução', () => {
    const l = patchLayout(
      [
        [-74, -34],
        [-34, 5],
      ],
      200,
    );
    expect(Math.max(l.pxWidth, l.pxHeight)).toBeLessThanOrEqual(4096);
  });
});
