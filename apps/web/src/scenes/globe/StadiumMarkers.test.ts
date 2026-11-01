import { describe, expect, it } from 'vitest';
import type { StadiumSummaryDTO } from '@pf/shared';
import { spreadPositions } from './StadiumMarkers';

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
