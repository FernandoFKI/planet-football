import { describe, expect, it } from 'vitest';
import { SphereGeometry, Vector3 } from 'three';
import { groupFocus, latLonToVector3, uvToLonLat } from './geo';

describe('latLonToVector3', () => {
  it('posiciona os pontos cardeais', () => {
    expect(latLonToVector3(0, 0).distanceTo(new Vector3(1, 0, 0))).toBeLessThan(1e-9);
    expect(latLonToVector3(0, 90).distanceTo(new Vector3(0, 0, -1))).toBeLessThan(1e-9);
    expect(latLonToVector3(90, 0).distanceTo(new Vector3(0, 1, 0))).toBeLessThan(1e-9);
  });

  it('é coerente com o UV do SphereGeometry', () => {
    const geo = new SphereGeometry(1, 36, 18);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    // vértice do equador no meio da grade
    for (const i of [100, 200, 300]) {
      const [lon, lat] = uvToLonLat(uv.getX(i), uv.getY(i));
      const expected = latLonToVector3(lat, lon);
      const actual = new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
      expect(actual.distanceTo(expected)).toBeLessThan(1e-6);
    }
  });
});

describe('groupFocus', () => {
  it('enquadra os países de uma continental (Europa) pelo centro na esfera', () => {
    const f = groupFocus([
      { centroid: [-2, 54], extent: 10 }, // Reino Unido
      { centroid: [-4, 40], extent: 10 }, // Espanha
      { centroid: [10, 51], extent: 8 }, // Alemanha
      { centroid: [12, 42], extent: 10 }, // Itália
    ])!;
    expect(f.centroid[0]).toBeGreaterThan(-5);
    expect(f.centroid[0]).toBeLessThan(10);
    expect(f.centroid[1]).toBeGreaterThan(42);
    expect(f.centroid[1]).toBeLessThan(52);
    expect(f.extent).toBeGreaterThan(10);
    expect(f.extent).toBeLessThanOrEqual(80);
  });
  it('atravessa o antimeridiano sem ir parar do outro lado do mundo', () => {
    const f = groupFocus([
      { centroid: [179, 0], extent: 2 },
      { centroid: [-179, 0], extent: 2 },
    ])!;
    expect(Math.abs(f.centroid[0])).toBeGreaterThan(170);
    expect(groupFocus([])).toBeNull();
  });
});
