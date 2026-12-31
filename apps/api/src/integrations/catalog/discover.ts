/**
 * Descoberta dos IDs das competições na API-Football (GET /leagues?country=…).
 * Funções puras + `discoverLeague`, que recebe o cliente (nos testes, um falso com
 * a resposta gravada em fixture; nunca a API real).
 *
 * Custo: 1 chamada por país (a resposta traz todas as competições dele e fica no
 * cache: descobrir as 9 do Brasil custa 1 chamada, e repetir custa 0).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { normalizeName } from '../../ingestion/location';
import {
  CATALOG,
  LEAGUE_IDS_FILE,
  nameMatch,
  type CatalogEntry,
  type LeagueIdRecord,
} from './leagueCatalog';

export interface LeagueCandidate {
  id: string;
  name: string;
  /** "League" ou "Cup", como o provedor manda. */
  type: string;
  country: string;
  /** Temporadas que o provedor tem. */
  seasons: number[];
  /** Cobertura na temporada pedida (eventos, escalações, estatísticas, classificação). */
  coverage: { events: boolean; lineups: boolean; statistics: boolean; standings: boolean } | null;
  /** Palavras a mais em relação ao apelido (menor = nome mais justo). */
  extra: number;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Candidatos de uma entrada do catálogo na resposta do /leagues, do mais justo ao menos. */
export function leagueCandidates(
  response: any[],
  entry: Pick<CatalogEntry, 'aliases' | 'exclude'> & { name?: string },
  season: number,
): LeagueCandidate[] {
  const out: LeagueCandidate[] = [];
  for (const item of response ?? []) {
    const league = item?.league;
    if (!league?.id || typeof league.name !== 'string') continue;
    const extra = nameMatch(entry as CatalogEntry, league.name);
    if (extra === null) continue;
    const seasons: any[] = Array.isArray(item.seasons) ? item.seasons : [];
    const s = seasons.find((x) => x?.year === season);
    const fx = s?.coverage?.fixtures;
    out.push({
      id: String(league.id),
      name: league.name,
      type: String(league.type ?? ''),
      country: String(item.country?.name ?? ''),
      seasons: seasons.map((x) => Number(x?.year)).filter(Number.isFinite),
      coverage: s
        ? {
            events: !!fx?.events,
            lineups: !!fx?.lineups,
            statistics: !!fx?.statistics_fixtures,
            standings: !!s.coverage?.standings,
          }
        : null,
      extra,
    });
  }
  return out.sort((a, b) => a.extra - b.extra || Number(a.id) - Number(b.id));
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/**
 * O candidato certo, quando dá para decidir sozinho: o único com o nome mais
 * justo. Dois empatados (ex.: "Paulista - A1" e "Paulista - Women" sem a palavra
 * proibida) = ambíguo: quem roda escolhe com `--id`.
 */
export function pickCandidate(candidates: LeagueCandidate[]): LeagueCandidate | null {
  if (!candidates.length) return null;
  const best = candidates.filter((c) => c.extra === candidates[0].extra);
  return best.length === 1 ? best[0] : null;
}

/** Entrada do catálogo pelo país do provedor e pelo nome que a pessoa digitou. */
export function entryFor(country: string, name: string): CatalogEntry | null {
  const c = normalizeName(country);
  const matches = CATALOG.filter(
    (e) => normalizeName(e.providerCountry) === c || normalizeName(e.name) === normalizeName(name),
  )
    .map((e) => {
      const byAlias = nameMatch(e, name);
      const byName = normalizeName(e.name) === normalizeName(name) ? 0 : null;
      const score = byName ?? byAlias;
      return { e, score };
    })
    .filter((x): x is { e: CatalogEntry; score: number } => x.score !== null)
    .sort((a, b) => a.score - b.score);
  return matches[0]?.e ?? null;
}

/** Novo conteúdo do league-ids.json com o ID gravado (função pura). */
export function withLeagueId(
  ids: Record<string, LeagueIdRecord>,
  slug: string,
  id: string,
  source: string,
): Record<string, LeagueIdRecord> {
  return { ...ids, [slug]: { apiFootball: id, verified: true, source } };
}

export function writeLeagueIds(
  ids: Record<string, LeagueIdRecord>,
  file: URL | string = LEAGUE_IDS_FILE,
) {
  writeFileSync(file, `${JSON.stringify(ids, null, 2)}\n`, 'utf8');
}

export const readIdsFile = (file: URL | string = LEAGUE_IDS_FILE) =>
  JSON.parse(readFileSync(file, 'utf8')) as Record<string, LeagueIdRecord>;

export interface DiscoverResult {
  entry: CatalogEntry;
  candidates: LeagueCandidate[];
  chosen: LeagueCandidate | null;
  /** Por que não escolheu sozinho (sem candidato, ambíguo, `--id` desconhecido). */
  problem: string | null;
}

/** Busca os candidatos de uma entrada (1 chamada por país, com cache) e escolhe. */
export async function discoverLeague(
  client: { get: (path: string, params: Record<string, string>) => Promise<unknown[]> },
  entry: CatalogEntry,
  opts: { season: number; forceId?: string; name?: string },
): Promise<DiscoverResult> {
  const response = await client.get('/leagues', { country: entry.providerCountry });
  // o nome digitado também vale como apelido (ex.: --name "Paulista - A1")
  const aliases = opts.name ? [...entry.aliases, normalizeName(opts.name)] : entry.aliases;
  const candidates = leagueCandidates(response, { ...entry, aliases }, opts.season);
  if (opts.forceId) {
    const chosen = candidates.find((c) => c.id === opts.forceId) ?? null;
    return {
      entry,
      candidates,
      chosen,
      problem: chosen ? null : `o ID ${opts.forceId} não está entre os candidatos`,
    };
  }
  const chosen = pickCandidate(candidates);
  return {
    entry,
    candidates,
    chosen,
    problem: chosen
      ? null
      : candidates.length
        ? 'mais de um candidato com o mesmo nome; escolha com --id'
        : `nenhuma competição de "${entry.providerCountry}" casou com ${entry.aliases.join(', ')}`,
  };
}
