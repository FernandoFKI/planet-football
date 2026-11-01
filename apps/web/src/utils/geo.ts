import { Vector3 } from 'three';

const DEG = Math.PI / 180;

/**
 * Converte latitude/longitude para um ponto na esfera.
 * Convenção compatível com o mapeamento UV padrão do SphereGeometry do Three.js:
 * longitude 0 em +X, longitude 90°E em -Z, polo norte em +Y.
 */
export function latLonToVector3(lat: number, lon: number, radius = 1): Vector3 {
  const phi = lat * DEG;
  const lambda = lon * DEG;
  return new Vector3(
    radius * Math.cos(phi) * Math.cos(lambda),
    radius * Math.sin(phi),
    -radius * Math.cos(phi) * Math.sin(lambda),
  );
}

/** Converte a coordenada UV de um ponto da esfera em [longitude, latitude]. */
export function uvToLonLat(u: number, v: number): [number, number] {
  return [u * 360 - 180, v * 180 - 90];
}
