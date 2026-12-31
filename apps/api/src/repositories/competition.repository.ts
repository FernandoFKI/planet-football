import { and, asc, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/mysql-core';
import type {
  CompetitionDTO,
  CompetitionKind,
  CompetitionRulesDTO,
  CupStagesDTO,
  MatchSummaryDTO,
  RoundsDTO,
  StandingRowDTO,
  StandingsDTO,
  StandingZoneInfo,
} from '@pf/shared';
import { seasonLabel } from '@pf/shared';
import type { Db } from '../db/client';
import { clubs, competitions, countries, matches, seasonGroups, seasons } from '../db/schema';
import { groupTables, knockoutRounds, membershipTables, type KnockoutRules } from '../domain/cup';
import type { TableRow } from '../domain/standings';
import { listMatchesByCompetition } from './match.repository';
import { roundOrder, roundStage, type RoundStage } from '../domain/rounds';
import { computeTable, pairKey } from '../domain/standings';
import {
  resolveCompetition,
  tiebreakText,
  zoneAt,
  type ResolvedCompetition,
} from '../integrations/catalog/competitions';
import type { CompetitionRules } from '../integrations/catalog/rules';
import { localMediaUrl } from '../services/media.service';
import { club, clubColumns } from './mappers';

/** Texto padrão do mata-mata sem regra própria. */
const DEFAULT_KNOCKOUT_NOTE =
  'Passa quem fizer mais gols no agregado; empatado, vale a disputa de pênaltis (sem gol fora de casa).';

const KIND_BY_TYPE: Record<string, CompetitionKind> = {
  LEAGUE: 'LEAGUE',
  CUP: 'CUP',
  INTERNATIONAL: 'CONTINENTAL',
};

/** Competição gravada com o país (ISO) e as regras da temporada. */
async function competitionWithRules(db: Db, id: number, season: string) {
  const [row] = await db
    .select({ c: competitions, countryCode: countries.code })
    .from(competitions)
    .leftJoin(countries, eq(countries.id, competitions.countryId))
    .where(eq(competitions.id, id));
  if (!row) return null;
  return {
    comp: row.c,
    ...resolveCompetition(
      {
        provider: row.c.provider,
        externalId: row.c.externalId,
        name: row.c.name,
        countryCode: row.countryCode,
      },
      season,
    ),
  };
}

export function rulesDto(rules: CompetitionRules): CompetitionRulesDTO {
  const confirmed = rules.zonesStatus === 'confirmado' && rules.tiebreakStatus === 'confirmado';
  const notes = [...(rules.notes ?? [])];
  if (rules.tiebreakStatus === 'a confirmar')
    notes.unshift(
      'Desempate desta temporada a confirmar no regulamento: por enquanto, pontos, vitórias, saldo e gols.',
    );
  if (rules.zonesStatus === 'a confirmar')
    notes.unshift(
      'Faixas de acesso, vaga e rebaixamento desta temporada a confirmar no regulamento.',
    );
  else if (rules.zonesStatus === 'fonte secundária')
    notes.unshift('Faixas desta temporada tiradas de fonte secundária, sem o regulamento oficial.');
  return { confirmed, notes, sources: rules.sources };
}

export async function findCompetitionDetail(db: Db, id: number): Promise<CompetitionDTO | null> {
  const [row] = await db
    .select({ c: competitions, countryCode: countries.code, countryName: countries.name })
    .from(competitions)
    .leftJoin(countries, eq(countries.id, competitions.countryId))
    .where(eq(competitions.id, id));
  if (!row) return null;

  // temporadas com pelo menos uma partida, da mais recente para a mais antiga
  const seasonRows = await db
    .select({
      id: seasons.id,
      name: seasons.name,
      startDate: seasons.startDate,
      endDate: seasons.endDate,
    })
    .from(seasons)
    .innerJoin(matches, eq(matches.seasonId, seasons.id))
    .where(eq(seasons.competitionId, id))
    .groupBy(seasons.id)
    .orderBy(desc(seasons.name));
  const names = seasonRows.map((s) => s.name);
  const current = names[0] ?? null;
  const { entry, rules } = resolveCompetition(
    {
      provider: row.c.provider,
      externalId: row.c.externalId,
      name: row.c.name,
      countryCode: row.countryCode,
    },
    current ?? '',
  );
  // fases que a competição tem (decide as abas do site)
  const stageRows = await db
    .selectDistinct({ round: matches.round })
    .from(matches)
    .where(eq(matches.competitionId, id));
  const stageSet = new Set(stageRows.map((r) => roundStage(r.round)));
  const tableStages = rules.tableStages ?? ['LEAGUE'];
  const membership = rules.groups?.mode === 'membership';
  const kind = entry?.kind ?? KIND_BY_TYPE[row.c.type] ?? 'LEAGUE';

  return {
    id: row.c.id,
    name: row.c.name,
    logoUrl: localMediaUrl(row.c.logoUrl),
    country: row.countryCode ? { code: row.countryCode, name: row.countryName! } : null,
    type: row.c.type,
    kind,
    countries:
      kind === 'CONTINENTAL' && seasonRows[0] ? await clubCountries(db, seasonRows[0].id) : [],
    rules: rulesDto(rules),
    seasons: names,
    seasonLabels: Object.fromEntries(
      seasonRows.map((s) => [s.name, seasonLabel(s.name, s.startDate, s.endDate)]),
    ),
    currentSeason: current,
    stages: {
      league: tableStages.some((st) => stageSet.has(st)),
      // grupos por pertença (Paulistão, MLS) aparecem dentro da classificação
      groups: stageSet.has('GROUP') && !membership,
      knockout: stageSet.has('KNOCKOUT') || stageSet.has('QUALIFYING'),
    },
  };
}

/** Países (ISO alfa-2) dos clubes que jogaram a temporada (mandantes e visitantes). */
export async function clubCountries(db: Db, seasonIdValue: number): Promise<string[]> {
  const home = alias(clubs, 'home_club');
  const away = alias(clubs, 'away_club');
  const rows = await db
    .selectDistinct({ home: home.countryId, away: away.countryId })
    .from(matches)
    .innerJoin(home, eq(home.id, matches.homeTeamId))
    .innerJoin(away, eq(away.id, matches.awayTeamId))
    .where(eq(matches.seasonId, seasonIdValue));
  const ids = [...new Set(rows.flatMap((r) => [r.home, r.away]).filter((x): x is number => !!x))];
  if (!ids.length) return [];
  const codes = await db
    .select({ code: countries.code })
    .from(countries)
    .where(inArray(countries.id, ids));
  return codes.map((c) => c.code).sort();
}

export async function seasonId(db: Db, competitionId: number, season: string) {
  const [s] = await db
    .select({ id: seasons.id })
    .from(seasons)
    .where(and(eq(seasons.competitionId, competitionId), eq(seasons.name, season)));
  return s?.id ?? null;
}

/** A lista oficial de líderes da temporada ficou sem alguém por dado inconsistente da fonte? */
export async function leadersPartial(db: Db, seasonIdValue: number) {
  const [s] = await db
    .select({ partial: seasons.leadersPartial })
    .from(seasons)
    .where(eq(seasons.id, seasonIdValue));
  return !!s?.partial;
}

type TableMatch = {
  homeTeamId: number;
  awayTeamId: number;
  homeScore: number | null;
  awayScore: number | null;
  status: string;
  scheduledAtUtc: Date;
  round: string | null;
};

/**
 * Tabela geral da temporada: as partidas das fases que contam (pontos corridos e,
 * em alguns estaduais, a fase de grupos), com os critérios da competição.
 */
async function generalTable(
  db: Db,
  competitionId: number,
  sid: number,
  resolved: ResolvedCompetition,
) {
  const stages: RoundStage[] = resolved.rules.tableStages ?? ['LEAGUE'];
  const all: TableMatch[] = await db
    .select({
      homeTeamId: matches.homeTeamId,
      awayTeamId: matches.awayTeamId,
      homeScore: matches.homeScore,
      awayScore: matches.awayScore,
      status: matches.status,
      scheduledAtUtc: matches.scheduledAtUtc,
      round: matches.round,
    })
    .from(matches)
    .where(and(eq(matches.competitionId, competitionId), eq(matches.seasonId, sid)))
    // playoff, mata-mata e (quase sempre) grupos ficam fora da tabela de pontos corridos
    .then((rows) => rows.filter((m) => stages.includes(roundStage(m.round))));

  const teamIds = [...new Set(all.flatMap((m) => [m.homeTeamId, m.awayTeamId]))];
  const clubRows = teamIds.length
    ? await db.select(clubColumns(clubs)).from(clubs).where(inArray(clubs.id, teamIds))
    : [];
  const byId = new Map(clubRows.map((c) => [c.id, club(c)]));

  const finished = all.filter(
    (m) => m.status === 'FINISHED' && m.homeScore !== null && m.awayScore !== null,
  ) as (TableMatch & { homeScore: number; awayScore: number })[];
  const open = all.filter((m) => m.status !== 'FINISHED' && m.status !== 'CANCELLED');

  // confronto direto só vale quando os dois jogos entre os empatados já aconteceram
  const pendingPairs = new Set(open.map((m) => pairKey(m.homeTeamId, m.awayTeamId)));
  const table = computeTable(
    finished,
    teamIds,
    (id) => byId.get(id)?.name ?? '',
    resolved.rules.tiebreaks,
    // os critérios dos adversários (Champions) só valem com a fase encerrada
    { pendingPairs, phaseComplete: finished.length > 0 && open.length === 0 },
  );
  return { table, byId, matchesCounted: finished.length };
}

async function officialGroups(db: Db, sid: number) {
  return new Map(
    (
      await db
        .select({ clubId: seasonGroups.clubId, name: seasonGroups.name })
        .from(seasonGroups)
        .where(eq(seasonGroups.seasonId, sid))
    ).map((g) => [g.clubId, g.name]),
  );
}

export async function computeStandings(
  db: Db,
  competitionId: number,
  season: string,
): Promise<StandingsDTO | null> {
  const sid = await seasonId(db, competitionId, season);
  if (!sid) return null;
  const resolved = await competitionWithRules(db, competitionId, season);
  if (!resolved) return null;
  const { rules } = resolved;
  const { table, byId, matchesCounted } = await generalTable(db, competitionId, sid, resolved);
  const zones = rules.zones;
  const clubOf = (id: number) => byId.get(id)!;

  // grupos por pertença (Paulistão, MLS): a tabela geral cortada pelo grupo de cada clube
  const groupRules = rules.groups?.mode === 'membership' ? rules.groups : null;
  const groups = groupRules ? membershipTables(table, await officialGroups(db, sid)) : [];

  return {
    season,
    matchesCounted,
    zones,
    tiebreakNote: tiebreakText(rules.tiebreaks),
    rows: toRows(table, clubOf, zones),
    groups: groups.map((g) => ({
      name: g.name,
      provisional: false,
      rows: toRows(g.rows, clubOf, groupRules!.zones),
    })),
    groupZones: groupRules?.zones ?? [],
    groupLabel: groupRules?.label,
    rules: rulesDto(rules),
  };
}

function toRows(
  table: TableRow[],
  clubOf: (id: number) => StandingRowDTO['club'],
  zones: StandingZoneInfo[],
): StandingRowDTO[] {
  return table.map((r, i) => ({
    position: i + 1,
    club: clubOf(r.teamId),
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
  }));
}

/** Grupos e mata-mata de uma copa, calculados das partidas da temporada. */
export async function computeCupStages(
  db: Db,
  competitionId: number,
  season: string,
): Promise<CupStagesDTO | null> {
  const sid = await seasonId(db, competitionId, season);
  if (!sid) return null;
  const resolved = await competitionWithRules(db, competitionId, season);
  if (!resolved) return null;
  const { rules } = resolved;
  const rows = await db
    .select({
      id: matches.id,
      homeTeamId: matches.homeTeamId,
      awayTeamId: matches.awayTeamId,
      homeScore: matches.homeScore,
      awayScore: matches.awayScore,
      homePenalties: matches.homePenalties,
      awayPenalties: matches.awayPenalties,
      status: matches.status,
      round: matches.round,
      scheduledAtUtc: matches.scheduledAtUtc,
    })
    .from(matches)
    .where(and(eq(matches.competitionId, competitionId), eq(matches.seasonId, sid)));

  const teamIds = [...new Set(rows.flatMap((m) => [m.homeTeamId, m.awayTeamId]))];
  const clubRows = teamIds.length
    ? await db.select(clubColumns(clubs)).from(clubs).where(inArray(clubs.id, teamIds))
    : [];
  const byId = new Map(clubRows.map((c) => [c.id, club(c)]));

  // grupos de quem jogou entre si (Libertadores, 2ª fase da Série C); os por
  // pertença (Paulistão, MLS) ficam na classificação
  const membership = rules.groups?.mode === 'membership';
  const zones = rules.groups?.zones ?? [];
  const groups = membership
    ? []
    : groupTables(
        rows,
        await officialGroups(db, sid),
        (id) => byId.get(id)?.name ?? '',
        rules.groups?.tiebreaks ?? rules.tiebreaks,
      );

  // regras do mata-mata; "melhor campanha" precisa da posição na primeira fase
  const ko: KnockoutRules = {
    onDraw: rules.knockout?.onDraw,
    bestOf: rules.knockout?.bestOf,
  };
  if (Object.values(ko.onDraw ?? {}).includes('betterPlaced')) {
    const { table } = await generalTable(db, competitionId, sid, resolved);
    ko.rank = new Map(table.map((r, i) => [r.teamId, i + 1]));
  }
  const rounds = knockoutRounds(rows, ko);
  // resumos das partidas do mata-mata (placar, data, estádio) para a tela
  const summaries = new Map<number, MatchSummaryDTO>();
  if (rounds.length)
    for (const m of await listMatchesByCompetition(db, competitionId, season))
      summaries.set(m.id, m);

  return {
    season,
    groupZones: zones,
    tiebreakNote: tiebreakText(rules.groups?.tiebreaks ?? rules.tiebreaks),
    knockoutNote: rules.knockout?.note ?? DEFAULT_KNOCKOUT_NOTE,
    groups: groups.map((g) => ({
      name: g.name,
      provisional: g.provisional,
      rows: toRows(g.rows, (id) => byId.get(id)!, zones),
    })),
    knockout: rounds.map((r) => ({
      round: r.round,
      ties: r.ties.map((t) => {
        // decidido pela regra do empate (sem pênaltis): visitante ou melhor campanha
        const tiedAggregate =
          !t.series && t.aggregate !== null && t.aggregate[0] === t.aggregate[1] && !t.penalties;
        return {
          teamA: byId.get(t.teamA)!,
          teamB: byId.get(t.teamB)!,
          legs: t.legs.map((l) => summaries.get(l.id)).filter((l): l is MatchSummaryDTO => !!l),
          aggregate: t.aggregate,
          penalties: t.penalties,
          winnerId: t.winnerId,
          series: t.series,
          decidedBy:
            tiedAggregate && t.winnerId !== null && t.drawRule !== 'penalties' ? t.drawRule : null,
        };
      }),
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
    .sort((a, b) => roundOrder(a.round) - roundOrder(b.round) || a.round.localeCompare(b.round));
  const current = rounds.find((r) => r.pending > 0)?.round ?? rounds.at(-1)?.round ?? null;
  return { season, rounds: rounds.map((r) => r.round), current };
}

/** Competições que têm partidas, as monitoradas primeiro, com país, tipo e divisão. */
export async function listCompetitions(db: Db) {
  const counts = db
    .select({
      competitionId: matches.competitionId,
      matchCount: sql<number>`COUNT(*)`.as('match_count'),
    })
    .from(matches)
    .groupBy(matches.competitionId)
    .as('counts');
  const rows = await db
    .select({
      id: competitions.id,
      provider: competitions.provider,
      externalId: competitions.externalId,
      name: competitions.name,
      type: competitions.type,
      logoUrl: competitions.logoUrl,
      isMonitored: competitions.isMonitored,
      countryCode: countries.code,
      countryName: countries.name,
      matchCount: counts.matchCount,
    })
    .from(competitions)
    .innerJoin(counts, eq(counts.competitionId, competitions.id))
    .leftJoin(countries, eq(countries.id, competitions.countryId))
    .orderBy(desc(competitions.isMonitored), asc(competitions.name));
  return rows.map((r) => {
    const { entry } = resolveCompetition(
      {
        provider: r.provider,
        externalId: r.externalId,
        name: r.name,
        countryCode: r.countryCode,
      },
      '',
    );
    return {
      id: r.id,
      name: r.name,
      logoUrl: localMediaUrl(r.logoUrl),
      matchCount: Number(r.matchCount),
      country: r.countryCode ? { code: r.countryCode, name: r.countryName! } : null,
      kind: entry?.kind ?? KIND_BY_TYPE[r.type] ?? 'LEAGUE',
      tier: entry?.tier ?? null,
    };
  });
}
