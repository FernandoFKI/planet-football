import { and, asc, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { CompetitionDTO, RoundsDTO, StandingsDTO } from '@pf/shared';
import { seasonLabel } from '@pf/shared';
import type { Db } from '../db/client';
import { clubs, competitions, countries, matches, seasons } from '../db/schema';
import { computeTable } from '../domain/standings';
import { standingZones, tiebreaksFor, zoneAt } from '../integrations/catalog/competitions';
import { localMediaUrl } from '../services/media.service';
import { club, clubColumns } from './mappers';

/** "Rodada 11" → 11; outros textos vão para o fim, em ordem alfabética. */
const roundNumber = (r: string) => Number(/(\d+)\s*$/.exec(r)?.[1] ?? Number.MAX_SAFE_INTEGER);

export async function findCompetitionDetail(db: Db, id: number): Promise<CompetitionDTO | null> {
  const [row] = await db
    .select({ c: competitions, countryCode: countries.code, countryName: countries.name })
    .from(competitions)
    .leftJoin(countries, eq(countries.id, competitions.countryId))
    .where(eq(competitions.id, id));
  if (!row) return null;

  // temporadas com pelo menos uma partida, da mais recente para a mais antiga
  const seasonRows = await db
    .select({ name: seasons.name, startDate: seasons.startDate, endDate: seasons.endDate })
    .from(seasons)
    .innerJoin(matches, eq(matches.seasonId, seasons.id))
    .where(eq(seasons.competitionId, id))
    .groupBy(seasons.id)
    .orderBy(desc(seasons.name));
  const names = seasonRows.map((s) => s.name);

  return {
    id: row.c.id,
    name: row.c.name,
    logoUrl: localMediaUrl(row.c.logoUrl),
    country: row.countryCode ? { code: row.countryCode, name: row.countryName! } : null,
    type: row.c.type,
    seasons: names,
    seasonLabels: Object.fromEntries(
      seasonRows.map((s) => [s.name, seasonLabel(s.name, s.startDate, s.endDate)]),
    ),
    currentSeason: names[0] ?? null,
  };
}

export async function seasonId(db: Db, competitionId: number, season: string) {
  const [s] = await db
    .select({ id: seasons.id })
    .from(seasons)
    .where(and(eq(seasons.competitionId, competitionId), eq(seasons.name, season)));
  return s?.id ?? null;
}

export async function computeStandings(
  db: Db,
  competitionId: number,
  season: string,
): Promise<StandingsDTO | null> {
  const sid = await seasonId(db, competitionId, season);
  if (!sid) return null;
  const [comp] = await db.select().from(competitions).where(eq(competitions.id, competitionId));

  const all = await db
    .select({
      homeTeamId: matches.homeTeamId,
      awayTeamId: matches.awayTeamId,
      homeScore: matches.homeScore,
      awayScore: matches.awayScore,
      status: matches.status,
      scheduledAtUtc: matches.scheduledAtUtc,
    })
    .from(matches)
    .where(and(eq(matches.competitionId, competitionId), eq(matches.seasonId, sid)));

  const teamIds = [...new Set(all.flatMap((m) => [m.homeTeamId, m.awayTeamId]))];
  const clubRows = teamIds.length
    ? await db.select(clubColumns(clubs)).from(clubs).where(inArray(clubs.id, teamIds))
    : [];
  const byId = new Map(clubRows.map((c) => [c.id, club(c)]));

  const finished = all.filter(
    (m) => m.status === 'FINISHED' && m.homeScore !== null && m.awayScore !== null,
  ) as {
    homeTeamId: number;
    awayTeamId: number;
    homeScore: number;
    awayScore: number;
    scheduledAtUtc: Date;
  }[];

  const zones = standingZones(comp.provider, comp.externalId, season);

  const table = computeTable(
    finished,
    teamIds,
    (id) => byId.get(id)?.name ?? '',
    tiebreaksFor(comp.provider, comp.externalId),
  );
  return {
    season,
    matchesCounted: finished.length,
    zones,
    rows: table.map((r, i) => ({
      position: i + 1,
      club: byId.get(r.teamId)!,
      played: r.played,
      wins: r.wins,
      draws: r.draws,
      losses: r.losses,
      goalsFor: r.goalsFor,
      goalsAgainst: r.goalsAgainst,
      goalDifference: r.goalDifference,
      points: r.points,
      form: r.form,
      zone: zoneAt(zones, i + 1)?.zone ?? null,
      zoneText: zoneAt(zones, i + 1)?.text ?? null,
    })),
  };
}

export async function listRounds(
  db: Db,
  competitionId: number,
  season: string,
): Promise<RoundsDTO | null> {
  const sid = await seasonId(db, competitionId, season);
  if (!sid) return null;
  const rows = await db
    .select({
      round: matches.round,
      pending: sql<number>`SUM(CASE WHEN ${matches.status} <> 'FINISHED' THEN 1 ELSE 0 END)`,
      firstAt: sql<Date>`MIN(${matches.scheduledAtUtc})`,
    })
    .from(matches)
    .where(
      and(
        eq(matches.competitionId, competitionId),
        eq(matches.seasonId, sid),
        isNotNull(matches.round),
      ),
    )
    .groupBy(matches.round)
    .orderBy(asc(sql`MIN(${matches.scheduledAtUtc})`));

  const rounds = rows
    .map((r) => ({ round: r.round!, pending: Number(r.pending) }))
    .sort((a, b) => roundNumber(a.round) - roundNumber(b.round) || a.round.localeCompare(b.round));
  const current = rounds.find((r) => r.pending > 0)?.round ?? rounds.at(-1)?.round ?? null;
  return { season, rounds: rounds.map((r) => r.round), current };
}

/** Competições que têm partidas, as monitoradas primeiro. */
export async function listCompetitions(db: Db) {
  const rows = await db
    .select({
      id: competitions.id,
      name: competitions.name,
      logoUrl: competitions.logoUrl,
      isMonitored: competitions.isMonitored,
      matchCount: sql<number>`COUNT(${matches.id})`,
    })
    .from(competitions)
    .innerJoin(matches, eq(matches.competitionId, competitions.id))
    .groupBy(competitions.id)
    .orderBy(desc(competitions.isMonitored), asc(competitions.name));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    logoUrl: localMediaUrl(r.logoUrl),
    matchCount: Number(r.matchCount),
  }));
}
