import { and, desc, eq, inArray, isNotNull, like, ne, or, sql } from 'drizzle-orm';
import type { ClubSummaryDTO, LeaderRowDTO, PlayerSummaryDTO } from '@pf/shared';
import type { Db } from '../db/client';
import {
  clubs,
  countries,
  lineupPlayers,
  lineups,
  matchEvents,
  matches,
  players,
  seasons,
} from '../db/schema';
import type { AppearanceRow, PlayerEventRow } from '../services/playerStats';
import type { SquadEventRow, SquadLineupRow } from '../services/squad';
import { club, clubColumns } from './mappers';

const SCORED = ['GOAL', 'PENALTY_GOAL'] as const;

export async function findPlayer(db: Db, id: number) {
  const [row] = await db
    .select({ p: players, countryCode: countries.code, countryName: countries.name })
    .from(players)
    .leftJoin(countries, eq(countries.id, players.nationalityCountryId))
    .where(eq(players.id, id));
  return row ?? null;
}

export async function listAppearances(db: Db, playerId: number): Promise<AppearanceRow[]> {
  return db
    .select({
      matchId: lineups.matchId,
      teamId: lineups.teamId,
      starter: lineupPlayers.isStarter,
      position: lineupPlayers.position,
      shirtNumber: lineupPlayers.shirtNumber,
    })
    .from(lineupPlayers)
    .innerJoin(lineups, eq(lineups.id, lineupPlayers.lineupId))
    .where(eq(lineupPlayers.playerId, playerId));
}

/** Lances válidos (anulados ficam de fora) em que o jogador é autor ou assistente/quem entra. */
export async function listPlayerEvents(db: Db, playerId: number): Promise<PlayerEventRow[]> {
  const rows = await db
    .select({
      matchId: matchEvents.matchId,
      type: matchEvents.type,
      teamId: matchEvents.teamId,
      playerId: matchEvents.playerId,
      assistPlayerId: matchEvents.assistPlayerId,
    })
    .from(matchEvents)
    .where(
      and(
        ne(matchEvents.status, 'CANCELLED'),
        or(eq(matchEvents.playerId, playerId), eq(matchEvents.assistPlayerId, playerId)),
      ),
    );
  return rows.map((r) => ({
    matchId: r.matchId,
    type: r.type,
    teamId: r.teamId,
    asPlayer: r.playerId === playerId,
    asAssist: r.assistPlayerId === playerId,
  }));
}

export async function clubsById(db: Db, ids: number[]): Promise<Map<number, ClubSummaryDTO>> {
  if (!ids.length) return new Map();
  const rows = await db.select(clubColumns(clubs)).from(clubs).where(inArray(clubs.id, ids));
  return new Map(rows.map((r) => [r.id, club(r)]));
}

/** Clube mais recente de cada jogador, pelas escalações importadas. */
async function latestClubs(db: Db, playerIds: number[]) {
  if (!playerIds.length) return new Map<number, ClubSummaryDTO>();
  const rows = await db
    .select({ playerId: lineupPlayers.playerId, club: clubColumns(clubs) })
    .from(lineupPlayers)
    .innerJoin(lineups, eq(lineups.id, lineupPlayers.lineupId))
    .innerJoin(matches, eq(matches.id, lineups.matchId))
    .innerJoin(clubs, eq(clubs.id, lineups.teamId))
    .where(inArray(lineupPlayers.playerId, playerIds))
    .orderBy(desc(matches.scheduledAtUtc));
  const out = new Map<number, ClubSummaryDTO>();
  for (const r of rows) if (!out.has(r.playerId)) out.set(r.playerId, club(r.club));
  return out;
}

export async function searchPlayers(db: Db, q: string, limit = 6): Promise<PlayerSummaryDTO[]> {
  const rows = await db
    .select({ id: players.id, name: players.name })
    .from(players)
    .where(like(players.name, `%${q}%`))
    .orderBy(players.name)
    .limit(limit);
  const clubOf = await latestClubs(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({ ...r, club: clubOf.get(r.id) ?? null }));
}

/**
 * Soma por jogador; quem trocou de clube na temporada aparece pelo clube onde
 * mais pontuou. Empate no valor: ordem alfabética.
 */
function toLeaders(
  rows: {
    playerId: number;
    name: string;
    teamId: number | null;
    value: number;
    penalties?: number;
  }[],
  clubOf: Map<number, ClubSummaryDTO>,
  limit: number,
): LeaderRowDTO[] {
  const byPlayer = new Map<
    number,
    {
      name: string;
      value: number;
      penalties: number;
      best: { teamId: number | null; value: number };
    }
  >();
  for (const r of rows) {
    const p = byPlayer.get(r.playerId) ?? {
      name: r.name,
      value: 0,
      penalties: 0,
      best: { teamId: null, value: -1 },
    };
    p.value += r.value;
    p.penalties += r.penalties ?? 0;
    if (r.value > p.best.value) p.best = { teamId: r.teamId, value: r.value };
    byPlayer.set(r.playerId, p);
  }
  return [...byPlayer.entries()]
    .sort(([, a], [, b]) => b.value - a.value || a.name.localeCompare(b.name, 'pt-BR'))
    .slice(0, limit)
    .map(([id, p]) => ({
      player: { id, name: p.name },
      club: p.best.teamId ? (clubOf.get(p.best.teamId) ?? null) : null,
      value: p.value,
      penalties: p.penalties,
    }));
}

/** Artilharia e líderes de assistência de uma temporada (gols contra e lances anulados fora). */
export async function competitionLeaders(
  db: Db,
  competitionId: number,
  seasonId: number,
  limit = 10,
) {
  const inSeason = and(
    eq(matches.competitionId, competitionId),
    eq(matches.seasonId, seasonId),
    ne(matchEvents.status, 'CANCELLED'),
    inArray(matchEvents.type, [...SCORED]),
  );
  const goals = await db
    .select({
      playerId: matchEvents.playerId,
      name: players.name,
      teamId: matchEvents.teamId,
      value: sql<number>`count(*)`.mapWith(Number),
      penalties: sql<number>`sum(${matchEvents.type} = 'PENALTY_GOAL')`.mapWith(Number),
    })
    .from(matchEvents)
    .innerJoin(matches, eq(matches.id, matchEvents.matchId))
    .innerJoin(players, eq(players.id, matchEvents.playerId))
    .where(inSeason)
    .groupBy(matchEvents.playerId, players.name, matchEvents.teamId);
  const assists = await db
    .select({
      playerId: matchEvents.assistPlayerId,
      name: players.name,
      teamId: matchEvents.teamId,
      value: sql<number>`count(*)`.mapWith(Number),
    })
    .from(matchEvents)
    .innerJoin(matches, eq(matches.id, matchEvents.matchId))
    .innerJoin(players, eq(players.id, matchEvents.assistPlayerId))
    .where(and(inSeason, isNotNull(matchEvents.assistPlayerId)))
    .groupBy(matchEvents.assistPlayerId, players.name, matchEvents.teamId);

  const teamIds = [
    ...new Set([...goals, ...assists].map((r) => r.teamId).filter((t): t is number => !!t)),
  ];
  const clubOf = await clubsById(db, teamIds);
  return {
    scorers: toLeaders(
      goals as {
        playerId: number;
        name: string;
        teamId: number | null;
        value: number;
        penalties: number;
      }[],
      clubOf,
      limit,
    ),
    assists: toLeaders(
      assists as { playerId: number; name: string; teamId: number | null; value: number }[],
      clubOf,
      limit,
    ).map((r) => ({ player: r.player, club: r.club, value: r.value })),
  };
}

/** Escalações e lances do clube na temporada da partida mais recente dele. */
export async function clubSquadRows(db: Db, clubId: number) {
  const [latest] = await db
    .select({ seasonId: matches.seasonId, season: seasons.name })
    .from(matches)
    .innerJoin(seasons, eq(seasons.id, matches.seasonId))
    .where(or(eq(matches.homeTeamId, clubId), eq(matches.awayTeamId, clubId)))
    .orderBy(desc(matches.scheduledAtUtc))
    .limit(1);
  if (!latest)
    return { season: null, lineups: [] as SquadLineupRow[], events: [] as SquadEventRow[] };

  const lineupRows: SquadLineupRow[] = await db
    .select({
      playerId: lineupPlayers.playerId,
      name: players.name,
      matchId: lineups.matchId,
      starter: lineupPlayers.isStarter,
      position: lineupPlayers.position,
      shirtNumber: lineupPlayers.shirtNumber,
    })
    .from(lineupPlayers)
    .innerJoin(lineups, eq(lineups.id, lineupPlayers.lineupId))
    .innerJoin(matches, eq(matches.id, lineups.matchId))
    .innerJoin(players, eq(players.id, lineupPlayers.playerId))
    .where(and(eq(lineups.teamId, clubId), eq(matches.seasonId, latest.seasonId)));

  const events: SquadEventRow[] = await db
    .select({
      matchId: matchEvents.matchId,
      type: matchEvents.type,
      playerId: matchEvents.playerId,
      assistPlayerId: matchEvents.assistPlayerId,
    })
    .from(matchEvents)
    .innerJoin(matches, eq(matches.id, matchEvents.matchId))
    .where(
      and(
        eq(matchEvents.teamId, clubId),
        eq(matches.seasonId, latest.seasonId),
        ne(matchEvents.status, 'CANCELLED'),
      ),
    );
  return { season: latest.season, lineups: lineupRows, events };
}
