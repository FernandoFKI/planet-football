/**
 * Diretório de municípios brasileiros (base aberta kelvins/municipios-brasileiros, MIT).
 * Usado na ingestão para dar coordenadas e estado às cidades que o provedor informa.
 */
import { readFileSync } from 'node:fs';
import { normalizeName } from '../../ingestion/location';

export interface Municipality {
  name: string;
  uf: string;
  lat: number;
  lng: number;
  timezone: string;
  capital: boolean;
}

type Row = [string, string, number, number, string, number];

let cache: { byName: Map<string, Municipality[]>; ufByStateName: Map<string, string> } | null =
  null;

function load() {
  if (cache) return cache;
  const rows = JSON.parse(
    readFileSync(new URL('./data/br-municipalities.json', import.meta.url), 'utf8'),
  ) as Row[];
  const states = JSON.parse(
    readFileSync(new URL('./data/br-states.json', import.meta.url), 'utf8'),
  ) as { uf: string; name: string }[];

  const byName = new Map<string, Municipality[]>();
  for (const [name, uf, lat, lng, timezone, capital] of rows) {
    const key = normalizeName(name);
    const list = byName.get(key) ?? [];
    list.push({ name, uf, lat, lng, timezone, capital: capital === 1 });
    byName.set(key, list);
  }
  const ufByStateName = new Map(states.map((s) => [normalizeName(s.name), s.uf]));
  for (const s of states) ufByStateName.set(normalizeName(s.uf), s.uf);
  cache = { byName, ufByStateName };
  return cache;
}

/** "Rio de Janeiro" ou "RJ" → "RJ". */
export function ufOf(stateName: string | null | undefined): string | null {
  if (!stateName) return null;
  return load().ufByStateName.get(normalizeName(stateName)) ?? null;
}

/**
 * Acha o município pelo nome e, se informado, pelo estado.
 * Sem estado: só aceita nomes únicos no país (ex.: "Bragança Paulista"),
 * ou a capital quando o nome existe em vários estados.
 */
export function findMunicipality(city: string, state?: string | null): Municipality | null {
  const list = load().byName.get(normalizeName(city));
  if (!list?.length) return null;
  const uf = ufOf(state);
  if (uf) return list.find((m) => m.uf === uf) ?? null;
  if (list.length === 1) return list[0];
  return list.find((m) => m.capital) ?? null;
}
