import { describe, expect, it } from 'vitest';
import type { StadiumSummaryDTO } from '@pf/shared';
import { PIN_HIT, separatePins, spreadPositions } from './MapPins';

const at = (id: number, lat: number, lng: number): StadiumSummaryDTO => ({
  id,
  name: `E${id}`,
  capacity: null,
  cityName: null,
  regionId: null,
  countryCode: null,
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

  const after = (pins: { id: number; x: number; y: number }[]) => {
    const off = separatePins(pins);
    return pins.map((p) => ({
      ...p,
      x: p.x + (off.get(p.id)?.dx ?? 0),
      y: p.y + (off.get(p.id)?.dy ?? 0),
    }));
  };
  const overlapping = (l: { x: number; y: number }[]) =>
    l.some((a, i) =>
      l.some(
        (b, j) =>
          i < j && Math.abs(a.x - b.x) < PIN_HIT.width && Math.abs(a.y - b.y) < PIN_HIT.height,
      ),
    );
  const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;

  it('dois que se sobrepõem ficam lado a lado, na ordem em que estavam', () => {
    const [a, b] = after([
      { id: 1, x: 100, y: 100 },
      { id: 2, x: 104, y: 110 },
    ]);
    expect(b.x - a.x).toBeGreaterThanOrEqual(PIN_HIT.width);
    expect(a.y).toBe(b.y);
  });

  it('muitos no mesmo ponto viram um bloco compacto em volta dele, sem sobrepor', () => {
    const pins = [1, 2, 3, 4, 5, 6].map((id) => ({ id, x: 500, y: 300 }));
    const moved = after(pins);
    expect(overlapping(moved)).toBe(false);
    expect(mean(moved.map((p) => p.x))).toBeCloseTo(500);
    expect(mean(moved.map((p) => p.y))).toBeCloseTo(300);
    // 3 x 2: nada a mais de 1,5 alfinete do centro na horizontal
    for (const p of moved) expect(Math.abs(p.x - 500)).toBeLessThanOrEqual(PIN_HIT.width * 1.5);
  });

  it('bloco que cairia em cima de um vizinho junta os dois grupos', () => {
    const pins = [
      ...[1, 2, 3, 4].map((id) => ({ id, x: 300, y: 300 })),
      { id: 5, x: 300 + PIN_HIT.width + 10, y: 300 },
    ];
    expect(overlapping(after(pins))).toBe(false);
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
