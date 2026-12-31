/**
 * Artilharia e assistências oficiais da temporada (API-Football
 * /players/topscorers e /players/topassists): 1 chamada cada, reaproveitando o
 * cache em disco do cliente.
 *
 * A lista do provedor às vezes traz registros duplicados (jogos e gols contados
 * em dobro: 66 jogos num campeonato de 38 rodadas), quase sempre de quem trocou
 * de clube depois da temporada: o provedor copia a linha da liga para o clube
 * novo. Esses jogadores são conferidos um a um em /players (1 chamada cada, com
 * cache): os números vêm da linha da liga (contada uma vez) e o clube é o que
 * aparece nas escalações e lances da temporada no banco, ou, sem isso, o que não
 * foi contratado depois do fim da temporada (/transfers, 1 chamada). Quem
 * continuar sem dado confiável fica de fora e a lista é marcada como parcial.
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
  /**
   * Outros clubes com a mesma linha, idêntica, na liga: cópia do provedor para o
   * clube novo de quem se transferiu. Aí o clube de `team` não é confiável.
   */
  alsoListedFor?: { externalId: string; name: string }[];
}

type Team = { externalId: string; name: string };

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
    const teamOf = (s: (typeof all)[number]): Team | null =>
      s.team?.id ? { externalId: String(s.team.id), name: String(s.team.name) } : null;
    // linhas idênticas contam uma vez; os outros clubes delas ficam anotados
    const groups = new Map<string, { stat: (typeof all)[number]; teams: Team[] }>();
    for (const st of all) {
      const key = JSON.stringify(line(st));
      const team = teamOf(st);
      const g = groups.get(key);
      if (!g) groups.set(key, { stat: st, teams: team ? [team] : [] });
      else if (team && !g.teams.some((t) => t.externalId === team.externalId)) g.teams.push(team);
    }
    const stats = [...groups.values()];
    if (!stats.length) return [];
    const lines = stats.map((g) => line(g.stat));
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
          position: POSITION[main.stat.games?.position] ?? null,
        },
        team: main.teams[0] ?? null,
        goals: lines.reduce((s, l) => s + l.goals, 0),
        penalties: lines.reduce((s, l) => s + l.penalties, 0),
        assists: lines.reduce((s, l) => s + l.assists, 0),
        appearances: lines.every((l) => l.appearances === null)
          ? null
          : lines.reduce((s, l) => s + num(l.appearances), 0),
        ...(main.teams.length > 1 ? { alsoListedFor: main.teams.slice(1) } : {}),
      },
    ];
  });
}

/** Transferência do provedor: data (AAAA-MM-DD) e o clube de destino. */
export interface PlanetTransfer {
  date: string;
  toTeam: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeTransfers(raw: any[]): PlanetTransfer[] {
  return raw.flatMap((r) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (r?.transfers ?? []).flatMap((t: any) =>
      t?.date && t?.teams?.in?.id ? [{ date: String(t.date), toTeam: String(t.teams.in.id) }] : [],
    ),
  );
}

/**
 * Clube da temporada entre os candidatos (linhas idênticas em clubes diferentes):
 * 1) o único que tem o jogador nas escalações ou lances da temporada no banco;
 * 2) senão, tira os clubes para onde ele só foi depois do fim da temporada.
 * Sobrou mais de um (ou nenhum)? null: não dá para saber com segurança.
 */
export function seasonClub(
  candidates: string[],
  seenWith: Set<string>,
  transfers: PlanetTransfer[] | null,
  seasonEnd: string | null,
): string | null {
  const seen = candidates.filter((c) => seenWith.has(c));
  if (seen.length === 1) return seen[0];
  if (!transfers || !seasonEnd) return null;
  const arrivedAfter = (c: string) => {
    const arrivals = transfers.filter((t) => t.toTeam === c).map((t) => t.date);
    return arrivals.length > 0 && arrivals.every((d) => d > seasonEnd);
  };
  const left = candidates.filter((c) => !arrivedAfter(c));
  return left.length === 1 ? left[0] : null;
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

/** Clubes (ID do provedor) em que o jogador aparece nas escalações ou lances da temporada. */
async function clubsSeenWith(db: Db, seasonId: number, playerExternalId: string) {
  const [rows] = (await db.execute(sql`
    select distinct c.external_id ext from (
      select l.team_id club_id, lp.player_id from lineup_players lp
        join lineups l on l.id = lp.lineup_id
        join matches m on m.id = l.match_id and m.season_id = ${seasonId}
      union
      select e.team_id, e.player_id from match_events e
        join matches m on m.id = e.match_id and m.season_id = ${seasonId}
      where e.status = 'VALID' and e.type <> 'OWN_GOAL'
    ) x
    join players p on p.id = x.player_id and p.provider = ${PROVIDER} and p.external_id = ${playerExternalId}
    join clubs c on c.id = x.club_id`)) as unknown as [{ ext: string }[]];
  return new Set(rows.map((r) => String(r.ext)));
}

const metric = (kind: LeaderKind) => (l: PlanetLeader) =>
  kind === 'SCORERS' ? l.goals : l.assists;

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
  const [{ seasonEnd }] = await db
    .select({ seasonEnd: t.seasons.endDate })
    .from(t.seasons)
    .where(eq(t.seasons.id, seasonId));
  const gamesOf = (ext: string) => games.get(ext) ?? null;

  /**
   * Confere um jogador suspeito em /players (e, se precisar, /transfers): devolve
   * os números da liga pelo clube da temporada, ou o motivo de ficar de fora.
   */
  const checked = new Map<string, Promise<PlanetLeader | string>>();
  const recheck = (l: PlanetLeader) => {
    const id = l.player.externalId;
    if (!checked.has(id))
      checked.set(
        id,
        (async () => {
          const [fresh] = normalizeLeaders(await client.get('/players', { id, season }), league);
          if (!fresh?.team) return 'a fonte não traz a linha da liga';
          const candidates = [fresh.team, ...(fresh.alsoListedFor ?? [])];
          const ids = candidates.map((c) => c.externalId);
          const seen = await clubsSeenWith(db, seasonId, id);
          let club = ids.length === 1 ? ids[0] : seasonClub(ids, seen, null, seasonEnd);
          if (!club) {
            const transfers = normalizeTransfers(await client.get('/transfers', { player: id }));
            club = seasonClub(ids, seen, transfers, seasonEnd);
          }
          if (!club)
            return `não dá para saber o clube (${candidates.map((c) => c.name).join(' ou ')})`;
          const rest = { ...fresh };
          delete rest.alsoListedFor;
          const fixed: PlanetLeader = {
            ...rest,
            player: { ...fresh.player, photoUrl: fresh.player.photoUrl ?? l.player.photoUrl },
            team: candidates.find((c) => c.externalId === club)!,
          };
          const { dropped } = plausibleLeaders([fixed], gamesOf);
          return dropped.length ? dropped[0].reason : fixed;
        })(),
      );
    return checked.get(id)!;
  };

  const summary: Record<LeaderKind, { saved: number; fixed: string[]; dropped: string[] }> = {
    SCORERS: { saved: 0, fixed: [], dropped: [] },
    ASSISTS: { saved: 0, fixed: [], dropped: [] },
  };
  for (const kind of t.LEADER_KIND) {
    const raw = await client.get(ENDPOINT[kind], { league, season });
    const { kept, dropped } = plausibleLeaders(normalizeLeaders(raw, league), gamesOf);
    const suspects = [...dropped.map((d) => d.leader), ...kept.filter((l) => l.alsoListedFor)];
    const good = kept.filter((l) => !l.alsoListedFor);
    for (const l of suspects) {
      const r = await recheck(l);
      if (typeof r === 'string') summary[kind].dropped.push(`${l.player.name} (${r})`);
      else {
        good.push(r);
        summary[kind].fixed.push(`${r.player.name}, ${r.team!.name}: ${metric(kind)(r)}`);
      }
    }
    // ordem da API, com os corrigidos no lugar certo (sort estável mantém os empates)
    const list = good
      .map((l, i) => ({ l, i }))
      .sort((a, b) => metric(kind)(b.l) - metric(kind)(a.l) || a.i - b.i)
      .map((x) => x.l);
    const players = await playerIds(db, list);
    const clubs = await clubIds(db, list);
    const rows = list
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
    summary[kind].saved = rows.length;
    const label = kind === 'SCORERS' ? 'artilharia' : 'assistências';
    log(`  → ${label}: ${rows.length} jogadores gravados`);
    for (const f of summary[kind].fixed) log(`    ✔ corrigido pela ficha do jogador: ${f}`);
    for (const d of summary[kind].dropped) log(`    ⚠ fora da lista: ${d}`);
  }
  const partial = summary.SCORERS.dropped.length + summary.ASSISTS.dropped.length > 0;
  await db.update(t.seasons).set({ leadersPartial: partial }).where(eq(t.seasons.id, seasonId));
  if (partial) log('  ⚠ lista marcada como parcial no site');
  return { competition: competition.name, seasonId, ...summary };
}
