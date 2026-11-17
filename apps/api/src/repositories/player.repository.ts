import { and, desc, eq, inArray, isNotNull, like, ne, or, sql } from 'drizzle-orm';
import type { ClubSummaryDTO, LeaderRowDTO, PlayerSummaryDTO } from '@pf/shared';
import { seasonLabel } from '@pf/shared';
import type { Db } from '../db/client';
import {
  clubs,
  competitions,
  countries,
  lineupPlayers,
  lineups,
  matchEvents,
  matches,
  players,
  seasonLeaders,
  seasons,
} from '../db/schema';
import type { AppearanceRow, PlayerEventRow } from '../services/playerStats';
import type { SquadEventRow, SquadLineupRow } from '../services/squad';
import { playerPhotoUrl } from '../services/media.service';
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
      photoUrl: null,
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
  return withPhotos(db, {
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
    ).map((r) => ({ player: r.player, photoUrl: null, club: r.club, value: r.value })),
  });
}

/** Preenche a foto de cada jogador das listas (uma consulta só). */
async function withPhotos<T extends { scorers: LeaderRowDTO[]; assists: LeaderRowDTO[] }>(
  db: Db,
  lists: T,
): Promise<T> {
  const ids = [...new Set([...lists.scorers, ...lists.assists].map((r) => r.player.id))];
  if (!ids.length) return lists;
  const rows = await db
    .select({
      id: players.id,
      provider: players.provider,
      externalId: players.externalId,
      photoUrl: players.photoUrl,
    })
    .from(players)
    .where(inArray(players.id, ids));
  const photo = new Map(
    rows.map((r) => [r.id, playerPhotoUrl(r.provider, r.externalId, r.photoUrl)]),
  );
  const fill = (r: LeaderRowDTO) => ({ ...r, photoUrl: photo.get(r.player.id) ?? null });
  return { ...lists, scorers: lists.scorers.map(fill), assists: lists.assists.map(fill) };
}

/** Escalações e lances do clube na temporada da partida mais recente dele. */
export async function clubSquadRows(db: Db, clubId: number) {
  const [latest] = await db
    .select({
      seasonId: matches.seasonId,
      season: seasons.name,
      startDate: seasons.startDate,
      endDate: seasons.endDate,
    })
    .from(matches)
    .innerJoin(seasons, eq(seasons.id, matches.seasonId))
    .where(or(eq(matches.homeTeamId, clubId), eq(matches.awayTeamId, clubId)))
    .orderBy(desc(matches.scheduledAtUtc))
    .limit(1);
  if (!latest)
    return {
      season: null,
      seasonLabel: null,
      lineups: [] as SquadLineupRow[],
      events: [] as SquadEventRow[],
    };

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
  return {
    season: latest.season,
    seasonLabel: seasonLabel(latest.season, latest.startDate, latest.endDate),
    lineups: lineupRows,
    events,
  };
}

/** Nome do provedor para citar a fonte na tela. */
export const PROVIDER_LABEL: Record<string, string> = { 'api-football': 'API-Football' };

/** Lista oficial (season_leaders) da temporada; vazia se ainda não foi importada. */
export async function officialLeaders(db: Db, seasonId: number, limit = 10) {
  const rows = await db
    .select({
      kind: seasonLeaders.kind,
      position: seasonLeaders.position,
      playerId: seasonLeaders.playerId,
      name: players.name,
      provider: players.provider,
      externalId: players.externalId,
      storedPhoto: players.photoUrl,
      clubId: seasonLeaders.clubId,
      goals: seasonLeaders.goals,
      penalties: seasonLeaders.penalties,
      assists: seasonLeaders.assists,
      appearances: seasonLeaders.appearances,
      source: seasonLeaders.source,
    })
    .from(seasonLeaders)
    .innerJoin(players, eq(players.id, seasonLeaders.playerId))
    .where(eq(seasonLeaders.seasonId, seasonId))
    .orderBy(seasonLeaders.kind, seasonLeaders.position);
  const clubOf = await clubsById(db, [
    ...new Set(rows.map((r) => r.clubId).filter((c): c is number => !!c)),
  ]);
  const toRow = (r: (typeof rows)[number], value: number, penalties?: number): LeaderRowDTO => ({
    player: { id: r.playerId, name: r.name },
    photoUrl: playerPhotoUrl(r.provider, r.externalId, r.storedPhoto),
    club: r.clubId ? (clubOf.get(r.clubId) ?? null) : null,
    value,
    ...(penalties === undefined ? {} : { penalties }),
    appearances: r.appearances,
  });
  return {
    provider: rows[0] ? (PROVIDER_LABEL[rows[0].source] ?? rows[0].source) : null,
    scorers: rows
      .filter((r) => r.kind === 'SCORERS')
      .slice(0, limit)
      .map((r) => toRow(r, r.goals, r.penalties)),
    assists: rows
      .filter((r) => r.kind === 'ASSISTS')
      .slice(0, limit)
      .map((r) => toRow(r, r.assists)),
  };
}

/** Partidas da temporada que têm lances importados (base do cálculo pelos lances). */
export async function countMatchesWithEvents(db: Db, competitionId: number, seasonId: number) {
  const [row] = await db
    .select({ n: sql<number>`count(distinct ${matchEvents.matchId})`.mapWith(Number) })
    .from(matchEvents)
    .innerJoin(matches, eq(matches.id, matchEvents.matchId))
    .where(and(eq(matches.competitionId, competitionId), eq(matches.seasonId, seasonId)));
  return row?.n ?? 0;
}

/** Temporadas em que o jogador aparece na lista oficial (gols e assistências da temporada). */
export async function officialSeasonsOfPlayer(db: Db, playerId: number) {
  const rows = await db
    .select({
      seasonId: seasonLeaders.seasonId,
      season: seasons.name,
      startDate: seasons.startDate,
      endDate: seasons.endDate,
      competitionId: competitions.id,
      competition: competitions.name,
      goals: seasonLeaders.goals,
      assists: seasonLeaders.assists,
      appearances: seasonLeaders.appearances,
      source: seasonLeaders.source,
    })
    .from(seasonLeaders)
    .innerJoin(seasons, eq(seasons.id, seasonLeaders.seasonId))
    .innerJoin(competitions, eq(competitions.id, seasons.competitionId))
    .where(eq(seasonLeaders.playerId, playerId))
    .orderBy(desc(seasons.name));
  // artilharia e assistências trazem os mesmos números do jogador: uma linha por temporada
  const bySeason = new Map<number, (typeof rows)[number]>();
  for (const r of rows) if (!bySeason.has(r.seasonId)) bySeason.set(r.seasonId, r);
  return [...bySeason.values()].map((r) => ({
    competition: { id: r.competitionId, name: r.competition },
    season: r.season,
    seasonLabel: seasonLabel(r.season, r.startDate, r.endDate),
    provider: PROVIDER_LABEL[r.source] ?? r.source,
    goals: r.goals,
    assists: r.assists,
    appearances: r.appearances,
  }));
}
