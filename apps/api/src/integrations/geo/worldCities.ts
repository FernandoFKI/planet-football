/**
 * Cidades fora do Brasil (GeoNames, CC BY 4.0: https://www.geonames.org), geradas
 * por `npm run geo:cities -w @pf/api`. Dão coordenada e fuso às cidades que o
 * provedor informa. O Brasil usa a base de municípios (cityDirectory.ts).
 */
import { readFileSync } from 'node:fs';
import { normalizeName } from '../../ingestion/location';

export interface WorldCity {
  name: string;
  iso2: string;
  /** Código de 1º nível do GeoNames (no Reino Unido: ENG, SCT, WLS, NIR). */
  admin1: string;
  /** Código de 2º nível do GeoNames (condado, província…). */
  admin2: string;
  lat: number;
  lng: number;
  timezone: string;
  population: number;
  /** Região do globo onde a cidade fica (id da feição, ex.: "GB-NW"); null sem regiões. */
  region: string | null;
}

/**
 * Nome em português das cidades que têm um consagrado (o GeoNames usa o nome
 * local). As demais ficam como no GeoNames: Manchester, Liverpool, Brighton.
 */
const PT_NAMES: Record<string, string> = {
  london: 'Londres',
  edinburgh: 'Edimburgo',
  // próximas ligas (etapa d)
  munchen: 'Munique',
  koln: 'Colônia',
  roma: 'Roma',
  milano: 'Milão',
  torino: 'Turim',
  napoli: 'Nápoles',
  firenze: 'Florença',
  genova: 'Gênova',
  venezia: 'Veneza',
  sevilla: 'Sevilha',
  marseille: 'Marselha',
  // Libertadores (etapa e)
  asuncion: 'Assunção',
  montevideo: 'Montevidéu',
  bogota: 'Bogotá',
};

/**
 * Lugares que o provedor usa e que não estão na base (menos de 1.000 habitantes):
 * a cidade vizinha mais próxima. Falmer é a vila na divisa de Brighton onde fica o
 * estádio do Brighton.
 */
const ALIASES: Record<string, string> = {
  'GB|falmer': 'brighton',
  // Buenos Aires aparece pelo nome do distrito federal
  'AR|capital federal': 'buenos aires',
  'AR|ciudad de buenos aires': 'buenos aires',
  'AR|ciudad autonoma de buenos aires': 'buenos aires',
  // o Monaco (Ligue 1) joga em Mônaco; o GeoNames chama a cidade de "Monaco"
  'MC|monte carlo': 'monaco',
};

/** Nome para mostrar: o português consagrado, senão o do GeoNames. */
export const displayName = (c: WorldCity) => PT_NAMES[normalizeName(c.name)] ?? c.name;

type Row = [string, string, string, string, string, number, number, string, number, string?];

let byKey: Map<string, WorldCity[]> | null = null;

function load() {
  if (byKey) return byKey;
  const rows = JSON.parse(
    readFileSync(new URL('./data/world-cities.json', import.meta.url), 'utf8'),
  ) as Row[];
  byKey = new Map();
  for (const [name, ascii, iso2, admin1, admin2, lat, lng, timezone, population, region] of rows) {
    const city = {
      name,
      iso2,
      admin1,
      admin2,
      lat,
      lng,
      timezone,
      population,
      region: region || null,
    };
    for (const n of new Set([normalizeName(name), normalizeName(ascii || name)])) {
      const key = `${iso2}|${n}`;
      byKey.set(key, [...(byKey.get(key) ?? []), city]);
    }
  }
  return byKey;
}

/**
 * Acha a cidade pelo nome dentro do país. Nomes repetidos no país (há vários
 * "Newport" no Reino Unido): fica a de maior população. Null se não estiver na base
 * (nem em ALIASES).
 */
export function findWorldCity(city: string, iso2: string): WorldCity | null {
  const key = `${iso2}|${normalizeName(city)}`;
  const alias = ALIASES[key];
  const list = load().get(alias ? `${iso2}|${alias}` : key);
  if (!list?.length) return null;
  return list.reduce((best, c) => (c.population > best.population ? c : best));
}
