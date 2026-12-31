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

/**
 * Alvo da câmera que enquadra um conjunto de países: o centro é a média das
 * direções dos centros (na esfera), e a abertura cresce com o espalhamento.
 */
export function groupFocus(
  items: { centroid: [number, number]; extent: number }[],
): { id: string; centroid: [number, number]; extent: number } | null {
  if (!items.length) return null;
  const rad = Math.PI / 180;
  let [x, y, z] = [0, 0, 0];
  for (const {
    centroid: [lng, lat],
  } of items) {
    x += Math.cos(lat * rad) * Math.cos(lng * rad);
    y += Math.cos(lat * rad) * Math.sin(lng * rad);
    z += Math.sin(lat * rad);
  }
  const lng = Math.atan2(y, x) / rad;
  const lat = Math.atan2(z, Math.hypot(x, y)) / rad;
  // maior distância (em graus) de um país ao centro, mais metade do tamanho dele
  let spread = 0;
  for (const it of items) {
    const [l2, p2] = it.centroid;
    const cos =
      Math.sin(lat * rad) * Math.sin(p2 * rad) +
      Math.cos(lat * rad) * Math.cos(p2 * rad) * Math.cos((l2 - lng) * rad);
    spread = Math.max(spread, Math.acos(Math.min(1, Math.max(-1, cos))) / rad + it.extent / 2);
  }
  return {
    id: `grupo:${items.length}:${lng.toFixed(1)},${lat.toFixed(1)}`,
    centroid: [lng, lat],
    extent: Math.min(80, spread * 2),
  };
}
