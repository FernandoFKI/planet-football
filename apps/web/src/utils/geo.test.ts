import { describe, expect, it } from 'vitest';
import { SphereGeometry, Vector3 } from 'three';
import { latLonToVector3, uvToLonLat } from './geo';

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
