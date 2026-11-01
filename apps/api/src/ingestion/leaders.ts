/**
 * Artilharia e assistências oficiais da temporada (API-Football
 * /players/topscorers e /players/topassists): 1 chamada cada, reaproveitando o
 * cache em disco do cliente.
 *
 * A lista do provedor às vezes traz registros duplicados (jogos e gols contados
 * em dobro: 62 jogos num campeonato de 38 rodadas). Esses jogadores são
 * descartados com aviso, em vez de aparecerem como líderes.
 */
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import * as t from '../db/schema';
import { fromValues, keepIfNull } from '../db/upsert';
import type { ApiFootballClient } from '../integrations/providers/api-football/client';
import { IngestionWriter } from './writer';

const PROVIDER = 'api-football';

export type LeaderKind = (typeof t.LEADER_KIND)[number];

const ENDPOINT: Record<LeaderKind, string> = {
  SCORERS: '/players/topscorers',
  ASSISTS: '/players/topassists',
};

const POSITION: Record<string, 'GK' | 'DF' | 'MF' | 'FW'> = {
  Goalkeeper: 'GK',
  Defender: 'DF',
  Midfielder: 'MF',
  Attacker: 'FW',
};

export interface PlanetLeader {
  player: {
    externalId: string;
    name: string;
    photoUrl: string | null;
    position: 'GK' | 'DF' | 'MF' | 'FW' | null;
  };
  /** Clube pelo qual mais jogou na competição (null se a API não informar). */
  team: { externalId: string; name: string } | null;
  goals: number;
  penalties: number;
  assists: number;
  appearances: number | null;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/**
 * Resposta da API → líderes, na ordem da API. Só conta as estatísticas da liga
 * pedida. Mais de uma entrada na mesma liga (troca de clube) é somada — a não ser
 * que sejam idênticas, o que é duplicata do provedor e conta uma vez só.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeLeaders(raw: any[], leagueId: string): PlanetLeader[] {
  return raw.flatMap((r) => {
    if (!r?.player?.id) return [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const all: any[] = (r.statistics ?? []).filter((s: any) => String(s?.league?.id) === leagueId);
    const line = (s: (typeof all)[number]) => ({
      goals: num(s.goals?.total),
      penalties: num(s.penalty?.scored),
      assists: num(s.goals?.assists),
      appearances: typeof s.games?.appearences === 'number' ? s.games.appearences : null,
    });
    const seen = new Set<string>();
    const stats = all.filter((s) => {
      const key = JSON.stringify(line(s));
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (!stats.length) return [];
    const lines = stats.map(line);
    // clube principal: a entrada com mais jogos (a primeira, no empate)
    let best = 0;
    lines.forEach((l, i) => {
      if (num(l.appearances) > num(lines[best].appearances)) best = i;
    });
    const main = stats[best];
    return [
      {
        player: {
          externalId: String(r.player.id),
          name: String(r.player.name),
          photoUrl: r.player.photo ?? null,
          position: POSITION[main.games?.position] ?? null,
        },
        team: main.team?.id
          ? { externalId: String(main.team.id), name: String(main.team.name) }
          : null,
        goals: lines.reduce((s, l) => s + l.goals, 0),
        penalties: lines.reduce((s, l) => s + l.penalties, 0),
        assists: lines.reduce((s, l) => s + l.assists, 0),
        appearances: lines.every((l) => l.appearances === null)
          ? null
          : lines.reduce((s, l) => s + num(l.appearances), 0),
      },
    ];
  });
}

/**
 * Separa os líderes impossíveis: mais jogos do que o clube disputou na temporada.
 * `gamesOf` devolve quantas partidas o clube tem na temporada (null = desconhecido,
 * aí não dá para checar e o jogador fica).
 */
export function plausibleLeaders(
  list: PlanetLeader[],
  gamesOf: (teamExternalId: string) => number | null,
) {
  const kept: PlanetLeader[] = [];
  const dropped: { leader: PlanetLeader; reason: string }[] = [];
  for (const l of list) {
    const max = l.team ? gamesOf(l.team.externalId) : null;
    if (max !== null && l.appearances !== null && l.appearances > max) {
      dropped.push({
        leader: l,
        reason: `${l.appearances} jogos, mas ${l.team!.name} disputou ${max} na temporada`,
      });
    } else kept.push(l);
  }
  return { kept, dropped };
}

/** Quantas partidas cada clube (pelo ID do provedor) tem na temporada. */
async function gamesByClub(db: Db, seasonId: number) {
  const rows = await db
    .select({ externalId: t.clubs.externalId, games: sql<number>`count(*)`.mapWith(Number) })
    .from(t.matches)
    .innerJoin(
      t.clubs,
      or(eq(t.clubs.id, t.matches.homeTeamId), eq(t.clubs.id, t.matches.awayTeamId)),
    )
    .where(and(eq(t.matches.seasonId, seasonId), eq(t.clubs.provider, PROVIDER)))
    .groupBy(t.clubs.externalId);
  return new Map(rows.map((r) => [r.externalId, r.games]));
}

/** Garante os jogadores na tabela players (pelo ID do provedor) e devolve externalId → id. */
async function playerIds(db: Db, leaders: PlanetLeader[]) {
  const unique = new Map(leaders.map((l) => [l.player.externalId, l.player]));
  if (!unique.size) return new Map<string, number>();
  await db
    .insert(t.players)
    .values(
      [...unique.values()].map((p) => ({
        provider: PROVIDER,
        externalId: p.externalId,
        name: p.name,
        position: p.position,
        photoUrl: p.photoUrl,
      })),
    )
    .onDuplicateKeyUpdate({
      set: {
        ...keepIfNull(t.players, ['position', 'photoUrl']),
        ...fromValues(t.players, ['updatedAt']),
      },
    });
  const rows = await db
    .select({ id: t.players.id, externalId: t.players.externalId })
    .from(t.players)
    .where(
      and(eq(t.players.provider, PROVIDER), inArray(t.players.externalId, [...unique.keys()])),
    );
  return new Map(rows.map((r) => [r.externalId, r.id]));
}

async function clubIds(db: Db, leaders: PlanetLeader[]) {
  const ext = [...new Set(leaders.flatMap((l) => (l.team ? [l.team.externalId] : [])))];
  if (!ext.length) return new Map<string, number>();
  const rows = await db
    .select({ id: t.clubs.id, externalId: t.clubs.externalId })
    .from(t.clubs)
    .where(and(eq(t.clubs.provider, PROVIDER), inArray(t.clubs.externalId, ext)));
  return new Map(rows.map((r) => [r.externalId, r.id]));
}

/**
 * Busca as duas listas e substitui as da temporada no banco. Precisa da
 * competição já importada (import:season), para ligar a lista à temporada certa.
 */
export async function importLeaders(
  db: Db,
  client: ApiFootballClient,
  league: string,
  season: string,
  log: (m: string) => void = console.log,
) {
  const [competition] = await db
    .select({ id: t.competitions.id, name: t.competitions.name })
    .from(t.competitions)
    .where(and(eq(t.competitions.provider, PROVIDER), eq(t.competitions.externalId, league)));
  if (!competition) {
    throw new Error(
      `Liga ${league} ainda não está no banco. Rode antes: npm run import:season -w @pf/api -- --league ${league} --season ${season}`,
    );
  }
  const seasonId = await new IngestionWriter(db, PROVIDER).season(competition.id, league, season);
  const games = await gamesByClub(db, seasonId);

  const summary: Record<LeaderKind, { saved: number; dropped: string[] }> = {
    SCORERS: { saved: 0, dropped: [] },
    ASSISTS: { saved: 0, dropped: [] },
  };
  for (const kind of t.LEADER_KIND) {
    const raw = await client.get(ENDPOINT[kind], { league, season });
    const { kept, dropped } = plausibleLeaders(
      normalizeLeaders(raw, league),
      (ext) => games.get(ext) ?? null,
    );
    const players = await playerIds(db, kept);
    const clubs = await clubIds(db, kept);
    const rows = kept
      .filter((l) => players.has(l.player.externalId))
      .map((l, i) => ({
        seasonId,
        kind,
        position: i + 1,
        playerId: players.get(l.player.externalId)!,
        clubId: l.team ? (clubs.get(l.team.externalId) ?? null) : null,
        goals: l.goals,
        penalties: l.penalties,
        assists: l.assists,
        appearances: l.appearances,
        source: PROVIDER,
      }));
    await db.transaction(async (tx) => {
      await tx
        .delete(t.seasonLeaders)
        .where(and(eq(t.seasonLeaders.seasonId, seasonId), eq(t.seasonLeaders.kind, kind)));
      if (rows.length) await tx.insert(t.seasonLeaders).values(rows);
    });
    summary[kind] = {
      saved: rows.length,
      dropped: dropped.map((d) => `${d.leader.player.name} (${d.reason})`),
    };
    const label = kind === 'SCORERS' ? 'artilharia' : 'assistências';
    log(`  → ${label}: ${rows.length} jogadores gravados`);
    for (const d of summary[kind].dropped) log(`    ⚠ descartado: ${d}`);
  }
  return { competition: competition.name, seasonId, ...summary };
}
