import { geoBounds, geoCentroid, geoContains } from 'd3-geo';
import type { Feature, Geometry } from 'geojson';

export type Bounds = [[number, number], [number, number]];

/** Qualquer coisa selecionável no globo: país, estado... */
export interface GeoItem {
  id: string;
  name: string;
  feature: Feature<Geometry>;
  centroid: [number, number];
  /** Maior extensão em graus (largura ou altura), usada para decidir o zoom. */
  extent: number;
  bounds: Bounds;
}

/** Calcula centróide, caixa e extensão de uma feição. */
export function measure(feature: Feature<Geometry>) {
  const bounds = geoBounds(feature) as Bounds;
  const [[west, south], [east, north]] = bounds;
  const width = east >= west ? east - west : east + 360 - west;
  return {
    bounds,
    centroid: geoCentroid(feature) as [number, number],
    extent: Math.max(width, north - south),
  };
}

/** Encontra o item que contém o ponto, testando primeiro a caixa delimitadora. */
export function findItemAt<T extends GeoItem>(list: T[], lon: number, lat: number): T | null {
  for (const item of list) {
    const [[west, south], [east, north]] = item.bounds;
    if (lat < south || lat > north) continue;
    const inLon = east >= west ? lon >= west && lon <= east : lon >= west || lon <= east;
    if (!inLon) continue;
    if (geoContains(item.feature, [lon, lat])) return item;
  }
  return null;
}
