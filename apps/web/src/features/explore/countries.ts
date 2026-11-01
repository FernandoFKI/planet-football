import { feature, mesh, neighbors } from 'topojson-client';
import type { Feature, Geometry, MultiLineString } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';
import countries from 'i18n-iso-countries';
import pt from 'i18n-iso-countries/langs/pt.json';
import { colorGraph } from './coloring';
import { findItemAt, measure, type GeoItem } from './geoItems';

countries.registerLocale(pt);

export interface Country extends GeoItem {
  /** ISO 3166-1 alfa-2 (ex.: "BR"); nulo para territórios sem código. */
  iso2: string | null;
  /** Índice da cor de mapa (vizinhos diferentes). */
  colorIndex: number;
}

export interface World {
  countries: Country[];
  /** Fronteiras entre países (linhas compartilhadas). */
  borders: MultiLineString;
  /** Litoral (linhas de um país só). */
  coast: MultiLineString;
}

export const MAP_COLORS = 6;

type CountryProps = { name: string };

export async function loadWorld(): Promise<World> {
  const res = await fetch('/geo/countries-low.topojson');
  if (!res.ok) throw new Error(`Falha ao carregar fronteiras (${res.status}).`);
  const topology = (await res.json()) as Topology<{
    countries: GeometryCollection<CountryProps>;
  }>;
  const object = topology.objects.countries;
  const colors = colorGraph(neighbors(object.geometries), MAP_COLORS);

  const countriesList = feature(topology, object).features.map((f, i) => {
    const numeric = f.id ? String(f.id) : null;
    const iso2 = numeric ? (countries.numericToAlpha2(numeric) ?? null) : null;
    const name = (iso2 && countries.getName(iso2, 'pt')) || f.properties.name;
    return {
      id: numeric ?? f.properties.name,
      iso2,
      name,
      colorIndex: colors[i],
      feature: f as Feature<Geometry>,
      ...measure(f),
    };
  });

  return {
    countries: countriesList,
    borders: mesh(topology, object, (a, b) => a !== b) as MultiLineString,
    coast: mesh(topology, object, (a, b) => a === b) as MultiLineString,
  };
}

export async function loadCountries(): Promise<Country[]> {
  return (await loadWorld()).countries;
}

export const findCountryAt = findItemAt<Country>;
