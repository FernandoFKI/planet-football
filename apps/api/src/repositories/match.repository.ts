import { and, asc, desc, eq, gte, inArray, lt, or, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/mysql-core';
import type { MatchDTO, MatchSummaryDTO } from '@pf/shared';
import type { Db } from '../db/client';
import {
  cities,
  clubs,
  competitions,
  countries,
  matches,
  regions,
  seasons,
  stadiums,
} from '../db/schema';
import { club, clubColumns, located } from './mappers';
import { localMediaUrl } from '../services/media.service';

const home = alias(clubs, 'home');
const away = alias(clubs, 'away');

/** Status que contam como "ao vivo" na aba Ao vivo e no globo. */
export const LIVE_STATUSES = ['LIVE', 'HALFTIME'] as const;

function baseQuery(db: Db) {
  return db
    .select({
      match: matches,
      home: clubColumns(home),
      away: clubColumns(away),
      competitionId: competitions.id,
      competitionName: competitions.name,
      competitionLogo: competitions.logoUrl,
      seasonName: seasons.name,
      stadiumId: stadiums.id,
      stadiumName: stadiums.name,
      cityName: cities.name,
      timeZone: cities.timezone,
      regionId: regions.geoKey,
      countryCode: countries.code,
    })
    .from(matches)
    .innerJoin(home, eq(home.id, matches.homeTeamId))
    .innerJoin(away, eq(away.id, matches.awayTeamId))
    .innerJoin(competitions, eq(competitions.id, matches.competitionId))
    .innerJoin(seasons, eq(seasons.id, matches.seasonId))
    .leftJoin(stadiums, eq(stadiums.id, matches.stadiumId))
    .leftJoin(cities, eq(cities.id, stadiums.cityId))
    .leftJoin(regions, eq(regions.id, cities.regionId))
    .leftJoin(countries, eq(countries.id, cities.countryId));
}

type Row = Awaited<ReturnType<ReturnType<typeof baseQuery>['execute']>>[number];

function toSummary(r: Row): MatchSummaryDTO {
  const m = r.match;
  return {
    id: m.id,
    status: m.status,
    minute: m.minute,
    extraMinute: m.extraMinute,
    scheduledAtUtc: m.scheduledAtUtc.toISOString(),
    home: club(r.home),
    away: club(r.away),
    homeScore: m.homeScore,
    awayScore: m.awayScore,
    competition: {
      id: r.competitionId,
      name: r.competitionName,
      logoUrl: localMediaUrl(r.competitionLogo),
    },
    season: r.seasonName,
    round: m.round,
    stadium: r.stadiumId ? { id: r.stadiumId, name: r.stadiumName! } : null,
    location:
      m.locationSource === 'NONE' ? null : located(m.locationLat, m.locationLng, m.locationSource),
  };
}

async function list(db: Db, where: SQL | undefined, order: 'asc' | 'desc' = 'asc', limit = 100) {
  const rows = await baseQuery(db)
    .where(where)
    .orderBy(order === 'asc' ? asc(matches.scheduledAtUtc) : desc(matches.scheduledAtUtc))
    .limit(limit);
  return rows.map(toSummary);
}

export async function findMatch(db: Db, id: number): Promise<MatchDTO | null> {
  const [row] = await baseQuery(db).where(eq(matches.id, id));
  if (!row) return null;
  const m = row.match;
  const summary = toSummary(row);
  return {
    ...summary,
    stadium: summary.stadium
      ? {
          ...summary.stadium,
          cityName: row.cityName,
          regionId: row.regionId,
          countryCode: row.countryCode,
          timeZone: row.timeZone,
        }
      : null,
    homePenalties: m.homePenalties,
    awayPenalties: m.awayPenalties,
    startedAtUtc: m.startedAtUtc?.toISOString() ?? null,
    finishedAtUtc: m.finishedAtUtc?.toISOString() ?? null,
  };
}

export const listLiveMatches = (db: Db) => list(db, inArray(matches.status, [...LIVE_STATUSES]));

/** Filtro opcional por competição (agenda). */
const ofCompetition = (competitionId?: number) =>
  competitionId ? eq(matches.competitionId, competitionId) : undefined;

/** Partidas entre [from, to) em UTC. */
export const listMatchesBetween = (db: Db, from: Date, to: Date, competitionId?: number) =>
  list(
    db,
    and(
      gte(matches.scheduledAtUtc, from),
      lt(matches.scheduledAtUtc, to),
      ofCompetition(competitionId),
    ),
    'asc',
    200,
  );

/** Só horário e status: para contar partidas por dia sem montar o resumo inteiro. */
export async function listKickoffsBetween(db: Db, from: Date, to: Date, competitionId?: number) {
  const rows = await db
    .select({ scheduledAtUtc: matches.scheduledAtUtc, status: matches.status })
    .from(matches)
    .where(
      and(
        gte(matches.scheduledAtUtc, from),
        lt(matches.scheduledAtUtc, to),
        ofCompetition(competitionId),
      ),
    );
  return rows.map((r) => ({
    scheduledAtUtc: r.scheduledAtUtc,
    live: (LIVE_STATUSES as readonly string[]).includes(r.status),
  }));
}

/** Horário da partida mais próxima antes de `at` e da mais próxima a partir de `at`. */
export async function nearestKickoffs(db: Db, at: Date, competitionId?: number) {
  const [before] = await db
    .select({ t: matches.scheduledAtUtc })
    .from(matches)
    .where(and(lt(matches.scheduledAtUtc, at), ofCompetition(competitionId)))
    .orderBy(desc(matches.scheduledAtUtc))
    .limit(1);
  const [after] = await db
    .select({ t: matches.scheduledAtUtc })
    .from(matches)
    .where(and(gte(matches.scheduledAtUtc, at), ofCompetition(competitionId)))
    .orderBy(asc(matches.scheduledAtUtc))
    .limit(1);
  return { before: before?.t ?? null, after: after?.t ?? null };
}

export const listMatchesByIds = (db: Db, ids: number[]) =>
  ids.length ? list(db, inArray(matches.id, ids), 'desc', ids.length) : Promise.resolve([]);

export const listMatchesByStadium = (db: Db, stadiumId: number, from?: Date, to?: Date) =>
  list(
    db,
    and(
      eq(matches.stadiumId, stadiumId),
      from ? gte(matches.scheduledAtUtc, from) : undefined,
      to ? lt(matches.scheduledAtUtc, to) : undefined,
    ),
    'desc',
  );

export const listMatchesByClub = (db: Db, clubId: number, limit = 20) =>
  list(db, or(eq(matches.homeTeamId, clubId), eq(matches.awayTeamId, clubId)), 'desc', limit);

/** Todas as partidas entre dois clubes, em qualquer mando, da mais recente para a mais antiga. */
export const listMatchesBetweenClubs = (db: Db, a: number, b: number, limit = 40) =>
  list(
    db,
    or(
      and(eq(matches.homeTeamId, a), eq(matches.awayTeamId, b)),
      and(eq(matches.homeTeamId, b), eq(matches.awayTeamId, a)),
    ),
    'desc',
    limit,
  );

export const listMatchesByCompetition = (
  db: Db,
  competitionId: number,
  season?: string,
  round?: string,
) =>
  list(
    db,
    and(
      eq(matches.competitionId, competitionId),
      season ? eq(seasons.name, season) : undefined,
      round ? eq(matches.round, round) : undefined,
    ),
    round ? 'asc' : 'desc',
    500,
  );
