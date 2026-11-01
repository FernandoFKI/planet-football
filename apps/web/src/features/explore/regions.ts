import { feature, mesh, neighbors } from 'topojson-client';
import type { Feature, Geometry, MultiLineString } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { colorGraph } from './coloring';
import { measure, type GeoItem } from './geoItems';

export type Lod = 'low' | 'medium';

export interface Region extends GeoItem {
  /** ISO 3166-2, ex.: "BR-SP". Também é o identificador na URL. */
  id: string;
  /** Sigla, ex.: "SP". */
  code: string;
  countryIso2: string;
  /** Mesma fronteira em mais detalhe, usada quando a câmera está perto. */
  featureDetailed: Feature<Geometry>;
  colorIndex: number;
}

/** Países que já têm divisões internas disponíveis. */
const REGION_SOURCES: Record<string, string> = {
  BR: 'br-states',
};

export const hasRegions = (iso2: string | null | undefined) => !!iso2 && iso2 in REGION_SOURCES;

type RegionProps = { code: string; name: string };
type RegionTopology = Topology<{ regions: GeometryCollection<RegionProps> }>;

async function fetchLevel(source: string, lod: Lod) {
  const res = await fetch(`/geo/${source}-${lod}.topojson`);
  if (!res.ok) throw new Error(`Falha ao carregar ${source}-${lod} (${res.status}).`);
  const topo = (await res.json()) as RegionTopology;
  return {
    features: feature(topo, topo.objects.regions).features,
    colors: colorGraph(neighbors(topo.objects.regions.geometries), 6),
    // Arcos usados por um único estado = fronteira externa do país.
    outline: mesh(topo, topo.objects.regions, (a, b) => a === b) as MultiLineString,
    // Arcos compartilhados = divisas entre estados.
    inner: mesh(topo, topo.objects.regions, (a, b) => a !== b) as MultiLineString,
  };
}

export interface RegionSet {
  regions: Region[];
  /** Contorno externo do país, coerente com as divisas dos estados. */
  outline: Record<Lod, MultiLineString>;
  /** Divisas entre estados. */
  inner: Record<Lod, MultiLineString>;
}

const cache = new Map<string, Promise<RegionSet>>();

export function loadRegionSet(iso2: string): Promise<RegionSet | null> {
  const source = REGION_SOURCES[iso2];
  if (!source) return Promise.resolve(null);

  if (!cache.has(iso2)) {
    const promise = Promise.all([fetchLevel(source, 'low'), fetchLevel(source, 'medium')]).then(
      ([low, medium]) => {
        const detailed = new Map(medium.features.map((f) => [String(f.id), f]));
        const regions: Region[] = low.features.map((f, i) => {
          const id = String(f.id);
          return {
            id,
            code: f.properties.code,
            name: f.properties.name,
            countryIso2: iso2,
            feature: f as Feature<Geometry>,
            featureDetailed: (detailed.get(id) ?? f) as Feature<Geometry>,
            colorIndex: low.colors[i],
            ...measure(f),
          };
        });
        return {
          regions,
          outline: { low: low.outline, medium: medium.outline },
          inner: { low: low.inner, medium: medium.inner },
        };
      },
    );
    promise.catch(() => cache.delete(iso2));
    cache.set(iso2, promise);
  }
  return cache.get(iso2)!;
}

export async function loadRegions(iso2: string): Promise<Region[]> {
  return (await loadRegionSet(iso2))?.regions ?? [];
}
