/**
 * Regras de negócio das rotas REST. Recebem o banco por parâmetro
 * para que os testes possam usar outra conexão.
 */
import { asc, eq, like } from 'drizzle-orm';
import type {
  ClubCampaignDTO,
  ClubDetailDTO,
  ClubSquadDTO,
  CompetitionLeadersDTO,
  PlayerDTO,
  HeadToHeadDTO,
  HealthResponse,
  MatchSummaryDTO,
  SearchResultDTO,
} from '@pf/shared';
import { env } from '../config/env';
import type { Db } from '../db/client';
import { countries, matches as matchesTable, regions } from '../db/schema';
import { badRequest, notFound } from '../http/errors';
import * as clubsRepo from '../repositories/club.repository';
import * as geo from '../repositories/geo.repository';
import * as competitionsRepo from '../repositories/competition.repository';
import * as details from '../repositories/matchDetails.repository';
import * as matchesRepo from '../repositories/match.repository';
import * as stadiumsRepo from '../repositories/stadium.repository';
import * as playersRepo from '../repositories/player.repository';
import { aggregatePlayer, usualPosition } from './playerStats';
import { num } from '../repositories/mappers';
import { summarizeHeadToHead } from './headToHead';
import { findCatalogEntry } from '../integrations/catalog/leagueCatalog';
import { playerPhotoUrl } from './media.service';
import { buildSquad } from './squad';
import { countByLocalDay, daysBetween, localDate, localDayRange, localDaysRange } from './calendar';

export function getHealth(): HealthResponse {
  return {
    status: 'ok',
    service: 'planet-football-api',
    version: env.version,
    timeUtc: new Date().toISOString(),
  };
}

// ---------- geografia ----------

export const listCountries = (db: Db) => geo.listCountries(db);
export const listCountriesWithStadiums = (db: Db) => geo.listCountriesWithStadiums(db);

async function requireCountry(db: Db, code: string) {
  const country = await geo.findCountry(db, code);
  if (!country) throw notFound('País');
  return country;
}

export async function listRegions(db: Db, countryCode: string) {
  return geo.listRegions(db, (await requireCountry(db, countryCode)).id);
}

export async function listCountryStadiums(db: Db, countryCode: string) {
  return stadiumsRepo.listStadiumsByCountry(db, (await requireCountry(db, countryCode)).id);
}

export async function listRegionStadiums(db: Db, regionId: string) {
  const region = await geo.findRegion(db, regionId);
  if (!region) throw notFound('Estado');
  return stadiumsRepo.listStadiumsByRegion(db, region.id);
}

// ---------- estádios, clubes, competições ----------

export async function getStadium(db: Db, id: number) {
  const stadium = await stadiumsRepo.findStadium(db, id);
  if (!stadium) throw notFound('Estádio');
  return stadium;
}

export async function listStadiumMatches(db: Db, id: number, from?: Date, to?: Date) {
  await getStadium(db, id);
  return matchesRepo.listMatchesByStadium(db, id, from, to);
}

export async function getClub(db: Db, id: number): Promise<ClubDetailDTO> {
  const club = await clubsRepo.findClub(db, id);
  if (!club) throw notFound('Clube');
  const recentMatches = await matchesRepo.listMatchesByClub(db, id, 10);
  return { ...club, recentMatches, campaign: await clubCampaign(db, id, recentMatches) };
}

export async function getClubSquad(db: Db, id: number): Promise<ClubSquadDTO> {
  if (!(await clubsRepo.findClub(db, id))) throw notFound('Clube');
  const { season, seasonLabel, lineups, events } = await playersRepo.clubSquadRows(db, id);
  return { season, seasonLabel, players: buildSquad(lineups, events) };
}

/**
 * Campanha na liga da partida mais recente do clube. Copas ficam de fora:
 * a "classificação" de um mata-mata não diz nada.
 */
async function clubCampaign(
  db: Db,
  clubId: number,
  recent: MatchSummaryDTO[],
): Promise<ClubCampaignDTO | null> {
  // a partida mais recente numa liga (a Libertadores pode ter sido depois)
  let latest: MatchSummaryDTO | null = null;
  let competition: Awaited<ReturnType<typeof clubsRepo.findCompetition>> | null = null;
  for (const m of recent) {
    const c = await clubsRepo.findCompetition(db, m.competition.id);
    // estadual também é "LEAGUE" no banco, mas a campanha é a da liga nacional
    const kind = c
      ? findCatalogEntry({ provider: c.provider, externalId: c.externalId })?.kind
      : null;
    if (c?.type === 'LEAGUE' && kind !== 'STATE') {
      [latest, competition] = [m, c];
      break;
    }
  }
  if (!latest || !competition) return null;
  const table = await competitionsRepo.computeStandings(db, competition.id, latest.season);
  const row = table?.rows.find((r) => r.club.id === clubId);
  if (!table || !row || row.played === 0) return null;
  return {
    competition: latest.competition,
    season: latest.season,
    seasonLabel:
      (await competitionsRepo.findCompetitionDetail(db, competition.id))?.seasonLabels[
        latest.season
      ] ?? latest.season,
    totalTeams: table.rows.length,
    row,
  };
}

export const listCompetitions = (db: Db) => competitionsRepo.listCompetitions(db);

export async function getCompetition(db: Db, id: number) {
  const c = await competitionsRepo.findCompetitionDetail(db, id);
  if (!c) throw notFound('Competição', true);
  return c;
}

/** Temporada pedida ou a mais recente com partidas. */
async function seasonOrCurrent(db: Db, id: number, season?: string) {
  const c = await getCompetition(db, id);
  const chosen = season ?? c.currentSeason;
  if (!chosen || !c.seasons.includes(chosen)) throw notFound('Temporada', true);
  return chosen;
}

/** Grupos e mata-mata (Libertadores). */
export async function getCupStages(db: Db, id: number, season?: string) {
  return (await competitionsRepo.computeCupStages(db, id, await seasonOrCurrent(db, id, season)))!;
}

export async function getStandings(db: Db, id: number, season?: string) {
  return (await competitionsRepo.computeStandings(db, id, await seasonOrCurrent(db, id, season)))!;
}

export async function getRounds(db: Db, id: number, season?: string) {
  return (await competitionsRepo.listRounds(db, id, await seasonOrCurrent(db, id, season)))!;
}

export async function getCompetitionLeaders(
  db: Db,
  id: number,
  season?: string,
): Promise<CompetitionLeadersDTO> {
  const chosen = await seasonOrCurrent(db, id, season);
  const sid = (await competitionsRepo.seasonId(db, id, chosen))!;
  // Lista oficial do provedor quando importada (import:leaders); senão, contada pelos lances.
  const official = await playersRepo.officialLeaders(db, sid);
  if (official.scorers.length || official.assists.length) {
    const partial = await competitionsRepo.leadersPartial(db, sid);
    return { season: chosen, source: 'official', matchesWithEvents: null, partial, ...official };
  }
  const [counted, matchesWithEvents] = await Promise.all([
    playersRepo.competitionLeaders(db, id, sid),
    playersRepo.countMatchesWithEvents(db, id, sid),
  ]);
  return { season: chosen, source: 'events', provider: null, matchesWithEvents, ...counted };
}

export async function listCompetitionMatches(db: Db, id: number, season?: string, round?: string) {
  const chosen = await seasonOrCurrent(db, id, season);
  return matchesRepo.listMatchesByCompetition(db, id, chosen, round);
}

// ---------- partidas ----------

export const listLiveMatches = (db: Db) => matchesRepo.listLiveMatches(db);

/** Partidas de um dia (AAAA-MM-DD) no fuso de quem consulta (`offset` em minutos; 0 = UTC). */
export function listMatchesOnDate(db: Db, date: string, offset = 0, competitionId?: number) {
  const { from, to } = localDayRange(date, offset);
  return matchesRepo.listMatchesBetween(db, from, to, competitionId);
}

/** Quantas partidas há em cada dia do intervalo (para o calendário). */
export async function listMatchDays(
  db: Db,
  first: string,
  last: string,
  offset = 0,
  competitionId?: number,
) {
  if (daysBetween(first, last) < 0) throw badRequest('O fim do intervalo vem antes do início.');
  if (daysBetween(first, last) > 62) throw badRequest('Intervalo máximo de 62 dias.');
  const { from, to } = localDaysRange(first, last, offset);
  return countByLocalDay(
    await matchesRepo.listKickoffsBetween(db, from, to, competitionId),
    offset,
  );
}

/**
 * Dia com partidas mais perto de `date`: o próprio dia, se tiver jogo; senão o mais
 * próximo para trás ou para frente (empate: o de frente). `null` sem nenhuma partida.
 */
export async function nearestMatchDay(db: Db, date: string, offset = 0, competitionId?: number) {
  const { from, to } = localDayRange(date, offset);
  const { before, after } = await matchesRepo.nearestKickoffs(db, from, competitionId);
  if (after && after < to) return { date };
  const candidates = [after, before].filter((t): t is Date => !!t);
  if (!candidates.length) return { date: null };
  const middle = from.getTime() + (to.getTime() - from.getTime()) / 2;
  candidates.sort((a, b) => Math.abs(a.getTime() - middle) - Math.abs(b.getTime() - middle));
  return { date: localDate(candidates[0], offset) };
}

export async function getMatch(db: Db, id: number) {
  const match = await matchesRepo.findMatch(db, id);
  if (!match) throw notFound('Partida', true);
  return match;
}

export async function getHeadToHead(db: Db, id: number): Promise<HeadToHeadDTO> {
  const match = await getMatch(db, id);
  const all = await matchesRepo.listMatchesBetweenClubs(db, match.home.id, match.away.id);
  return summarizeHeadToHead(all, match.home.id, match.away.id, match.id);
}

async function sides(db: Db, id: number) {
  const [m] = await db
    .select({ homeTeamId: matchesTable.homeTeamId, awayTeamId: matchesTable.awayTeamId })
    .from(matchesTable)
    .where(eq(matchesTable.id, id));
  if (!m) throw notFound('Partida', true);
  return m;
}

export const listMatchEvents = async (db: Db, id: number) =>
  details.listEvents(db, id, await sides(db, id));
export const listMatchStatistics = async (db: Db, id: number) =>
  details.listStatistics(db, id, await sides(db, id));
export const listMatchLineups = async (db: Db, id: number) =>
  details.listLineups(db, id, await sides(db, id));

// ---------- jogadores ----------

/** Camisa usada na partida mais recente (as partidas já vêm da mais nova para a mais antiga). */
function latestNumber(
  recentFirst: MatchSummaryDTO[],
  appearances: { matchId: number; shirtNumber?: number | null }[],
) {
  for (const m of recentFirst) {
    const a = appearances.find((x) => x.matchId === m.id && x.shirtNumber != null);
    if (a) return a.shirtNumber!;
  }
  return null;
}

export async function getPlayer(db: Db, id: number): Promise<PlayerDTO> {
  const row = await playersRepo.findPlayer(db, id);
  if (!row) throw notFound('Jogador');
  const [appearances, events] = await Promise.all([
    playersRepo.listAppearances(db, id),
    playersRepo.listPlayerEvents(db, id),
  ]);
  const { totals, lines } = aggregatePlayer(appearances, events);
  const summaries = await matchesRepo.listMatchesByIds(
    db,
    lines.map((l) => l.matchId),
  );
  const lineOf = new Map(lines.map((l) => [l.matchId, l]));
  const recent = summaries.slice(0, 20);
  // clubes na ordem da partida mais recente
  const clubIds = [
    ...new Set(summaries.map((m) => lineOf.get(m.id)?.clubId).filter((c): c is number => !!c)),
  ];
  const [clubOf, official] = await Promise.all([
    playersRepo.clubsById(db, clubIds),
    playersRepo.officialSeasonsOfPlayer(db, id),
  ]);
  return {
    id: row.p.id,
    name: row.p.name,
    position: row.p.position ?? usualPosition(appearances),
    number: latestNumber(summaries, appearances),
    nationality: row.countryCode ? { code: row.countryCode, name: row.countryName! } : null,
    photoUrl: playerPhotoUrl(row.p.provider, row.p.externalId, row.p.photoUrl),
    clubs: clubIds.map((c) => clubOf.get(c)!).filter(Boolean),
    totals,
    matches: recent.map((m) => {
      const l = lineOf.get(m.id)!;
      return {
        match: m,
        clubId: l.clubId,
        started: l.started,
        goals: l.goals,
        assists: l.assists,
        yellowCards: l.yellowCards,
        redCards: l.redCards,
      };
    }),
    official,
  };
}

// ---------- busca ----------

/**
 * `%`, `_` e `\` digitados viram texto comum no LIKE (senão "%%" listaria tudo).
 * Não é questão de injeção (as consultas são parametrizadas), é de resultado certo.
 */
export const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

export async function search(db: Db, query: string): Promise<SearchResultDTO> {
  const q = escapeLike(query.trim());
  const pattern = `%${q}%`;
  // utf8mb4_unicode_ci ignora acento e caixa: "sao" encontra "São".
  const [clubs, players, stadiums, competitions, countryRows, regionRows] = await Promise.all([
    clubsRepo.searchClubs(db, q),
    playersRepo.searchPlayers(db, q),
    stadiumsRepo.searchStadiums(db, q),
    clubsRepo.searchCompetitions(db, q),
    db
      .select()
      .from(countries)
      .where(like(countries.name, pattern))
      .orderBy(asc(countries.name))
      .limit(5),
    db
      .select({ region: regions, countryCode: countries.code })
      .from(regions)
      .innerJoin(countries, eq(countries.id, regions.countryId))
      .where(like(regions.name, pattern))
      .orderBy(asc(regions.name))
      .limit(5),
  ]);

  return {
    query: query.trim(),
    clubs,
    players,
    stadiums,
    competitions,
    countries: countryRows.map((c) => ({
      code: c.code,
      iso2: c.iso2,
      name: c.name,
      geoKey: c.geoKey,
      centroid: { lat: num(c.centroidLat)!, lng: num(c.centroidLng)! },
    })),
    regions: regionRows.map(({ region: r, countryCode }) => ({
      id: r.geoKey,
      code: r.code,
      name: r.name,
      centroid: { lat: num(r.centroidLat)!, lng: num(r.centroidLng)! },
      countryCode,
    })),
  };
}
