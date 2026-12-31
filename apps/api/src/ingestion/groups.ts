/**
 * Grupos da fase de grupos de uma copa (Libertadores), pela classificação do
 * provedor (API-Football /standings: 1 chamada por temporada, com cache em disco).
 * Só o nome do grupo de cada clube é gravado: a tabela continua calculada das
 * partidas, como nas ligas.
 */
import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/client';
import * as t from '../db/schema';
import { fromValues } from '../db/upsert';
import type { ApiFootballClient } from '../integrations/providers/api-football/client';

const PROVIDER = 'api-football';

export interface PlanetGroupEntry {
  teamExternalId: string;
  /** "Grupo A" (ou o texto do provedor, quando não tiver a letra). */
  group: string;
}

/** "Group A" → "Grupo A"; "Eastern Conference" → "Conferência Leste" (MLS). */
export function groupName(raw: string): string {
  const letter = /group\s+([A-Z])\b/i.exec(raw)?.[1];
  if (letter) return `Grupo ${letter.toUpperCase()}`;
  if (/eastern|\beast\b/i.test(raw) && /conference/i.test(raw)) return 'Conferência Leste';
  if (/western|\bwest\b/i.test(raw) && /conference/i.test(raw)) return 'Conferência Oeste';
  return raw.replace(/^[^:]*:\s*/, '').trim();
}

/**
 * Item de GET /standings: `league.standings` é uma lista por grupo. O nome vem
 * como "Group A" (às vezes com prefixo, ex.: "CONMEBOL Libertadores: Group A") ou,
 * na MLS, como a conferência. Ligas de pontos corridos têm uma lista só, sem
 * grupos: devolve vazio. Se vier também uma lista geral com todos os clubes (ex.:
 * a do Supporters' Shield junto das conferências), ela é descartada.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeGroupStandings(response: any[]): PlanetGroupEntry[] {
  const raw: unknown[] = response?.[0]?.league?.standings ?? [];
  const lists = raw.filter(Array.isArray) as { group?: unknown; team?: { id?: unknown } }[][];
  if (lists.length < 2) return [];
  const total = lists.reduce((n, l) => n + l.length, 0);
  // lista geral: tem tantos clubes quanto todas as outras juntas
  const kept = lists.length > 2 ? lists.filter((l) => l.length * 2 < total) : lists;
  const out: PlanetGroupEntry[] = [];
  for (const list of kept) {
    for (const entry of list) {
      const text = typeof entry?.group === 'string' ? entry.group : '';
      const id = entry?.team?.id;
      if (!id || !text) continue;
      out.push({ teamExternalId: String(id), group: groupName(text) });
    }
  }
  return out;
}

/** Grava o grupo de cada clube na temporada. Devolve quantos clubes ganharam grupo. */
export async function importGroups(
  db: Db,
  client: ApiFootballClient,
  league: string,
  season: string,
): Promise<number> {
  const entries = normalizeGroupStandings(await client.get('/standings', { league, season }));
  if (!entries.length) return 0;
  return saveGroups(db, league, season, entries);
}

export async function saveGroups(
  db: Db,
  league: string,
  season: string,
  entries: PlanetGroupEntry[],
  provider = PROVIDER,
) {
  const [s] = await db
    .select({ id: t.seasons.id })
    .from(t.seasons)
    .innerJoin(t.competitions, eq(t.competitions.id, t.seasons.competitionId))
    .where(
      and(
        eq(t.competitions.provider, provider),
        eq(t.competitions.externalId, league),
        eq(t.seasons.name, season),
      ),
    );
  if (!s) throw new Error('Importe a temporada antes dos grupos (import:season).');
  const clubs = await db
    .select({ id: t.clubs.id, externalId: t.clubs.externalId })
    .from(t.clubs)
    .where(
      and(
        eq(t.clubs.provider, provider),
        inArray(
          t.clubs.externalId,
          entries.map((e) => e.teamExternalId),
        ),
      ),
    );
  const byExternal = new Map(clubs.map((c) => [c.externalId, c.id]));
  const rows = entries
    .filter((e) => byExternal.has(e.teamExternalId))
    .map((e) => ({ seasonId: s.id, clubId: byExternal.get(e.teamExternalId)!, name: e.group }));
  if (!rows.length) return 0;
  await db
    .insert(t.seasonGroups)
    .values(rows)
    .onDuplicateKeyUpdate({ set: fromValues(t.seasonGroups, ['name', 'updatedAt']) });
  return rows.length;
}
