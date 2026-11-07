import { describe, expect, it } from 'vitest';
import type { StadiumSummaryDTO } from '@pf/shared';
import { PIN_HIT, separatePins, spreadPositions } from './MapPins';

const at = (id: number, lat: number, lng: number): StadiumSummaryDTO => ({
  id,
  name: `E${id}`,
  capacity: null,
  cityName: null,
  regionId: null,
  location: { lat, lng, source: 'CITY' },
  clubs: [],
});

describe('spreadPositions', () => {
  it('mantém estádios isolados e afasta os empilhados', () => {
    const p = spreadPositions([at(1, -22.9, -43.2), at(2, -23.5, -46.6), at(3, -23.5, -46.6)]);
    expect(p.get(1)).toEqual({ lat: -22.9, lng: -43.2 });
    const a = p.get(2)!;
    const b = p.get(3)!;
    expect(Math.hypot(a.lat - b.lat, a.lng - b.lng)).toBeGreaterThan(0.05);
  });
});

describe('separatePins', () => {
  it('não mexe em alfinetes afastados', () => {
    expect(
      separatePins([
        { id: 1, x: 100, y: 100 },
        { id: 2, x: 200, y: 100 },
      ]).size,
    ).toBe(0);
  });

  it('põe lado a lado os que se sobrepõem, sem sair do centro', () => {
    const pins = [
      { id: 1, x: 100, y: 100 },
      { id: 2, x: 104, y: 110 },
      { id: 3, x: 101, y: 95 },
    ];
    const off = separatePins(pins);
    const xs = pins.map((p) => p.x + (off.get(p.id) ?? 0)).sort((a, b) => a - b);
    expect(xs[1] - xs[0]).toBeGreaterThanOrEqual(PIN_HIT.width);
    expect(xs[2] - xs[1]).toBeGreaterThanOrEqual(PIN_HIT.width);
    const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
    expect(mean(xs)).toBeCloseTo(mean(pins.map((p) => p.x)));
  });

  it('alfinetes um acima do outro (sem sobrepor) ficam onde estão', () => {
    expect(
      separatePins([
        { id: 1, x: 100, y: 100 },
        { id: 2, x: 100, y: 140 },
      ]).size,
    ).toBe(0);
  });
});
