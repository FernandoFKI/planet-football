import { and, asc, eq, inArray } from 'drizzle-orm';
import { alias } from 'drizzle-orm/mysql-core';
import type { LineupDTO, MatchEventDTO, MatchLineupsDTO, MatchStatDTO } from '@pf/shared';
import type { Db } from '../db/client';
import { clubs, lineupPlayers, lineups, matchEvents, matchStatistics, players } from '../db/schema';
import { club, clubColumns, num } from './mappers';

const scorer = alias(players, 'scorer');
const assistant = alias(players, 'assistant');

type Sides = { homeTeamId: number; awayTeamId: number };
const sideOf = (teamId: number | null, m: Sides) =>
  teamId === m.homeTeamId ? 'home' : teamId === m.awayTeamId ? 'away' : null;

export async function listEvents(db: Db, matchId: number, m: Sides): Promise<MatchEventDTO[]> {
  const rows = await db
    .select({
      e: matchEvents,
      playerName: scorer.name,
      assistName: assistant.name,
    })
    .from(matchEvents)
    .leftJoin(scorer, eq(scorer.id, matchEvents.playerId))
    .leftJoin(assistant, eq(assistant.id, matchEvents.assistPlayerId))
    .where(eq(matchEvents.matchId, matchId))
    .orderBy(asc(matchEvents.minute), asc(matchEvents.extraMinute), asc(matchEvents.id));

  return rows.map(({ e, playerName, assistName }) => ({
    id: e.id,
    type: e.type,
    detail: e.detail,
    minute: e.minute,
    extraMinute: e.extraMinute,
    status: e.status,
    side: sideOf(e.teamId, m),
    player: e.playerId && playerName ? { id: e.playerId, name: playerName } : null,
    assist: e.assistPlayerId && assistName ? { id: e.assistPlayerId, name: assistName } : null,
  }));
}

/** Ordem de exibição das estatísticas. */
export const STAT_ORDER = [
  'possession',
  'xg',
  'shots',
  'shots_on_target',
  'shots_off_target',
  'shots_blocked',
  'shots_inside_box',
  'shots_outside_box',
  'corners',
  'offsides',
  'fouls',
  'yellow_cards',
  'red_cards',
  'saves',
  'passes',
  'passes_accurate',
  'pass_accuracy',
];

export async function listStatistics(db: Db, matchId: number, m: Sides): Promise<MatchStatDTO[]> {
  const rows = await db
    .select()
    .from(matchStatistics)
    .where(and(eq(matchStatistics.matchId, matchId), eq(matchStatistics.period, 'ALL')));
  const byType = new Map<string, MatchStatDTO>();
  for (const r of rows) {
    const entry = byType.get(r.statType) ?? { statType: r.statType, home: null, away: null };
    const side = sideOf(r.teamId, m);
    if (side) entry[side] = num(r.valueNumeric);
    byType.set(r.statType, entry);
  }
  const rank = (t: string) => {
    const i = STAT_ORDER.indexOf(t);
    return i === -1 ? STAT_ORDER.length : i;
  };
  return [...byType.values()].sort((a, b) => rank(a.statType) - rank(b.statType));
}

export async function listLineups(db: Db, matchId: number, m: Sides): Promise<MatchLineupsDTO> {
  const rows = await db
    .select({ lineup: lineups, team: clubColumns(clubs) })
    .from(lineups)
    .innerJoin(clubs, eq(clubs.id, lineups.teamId))
    .where(eq(lineups.matchId, matchId));
  const result: MatchLineupsDTO = { home: null, away: null };
  if (!rows.length) return result;

  const playerRows = await db
    .select({ lp: lineupPlayers, name: players.name })
    .from(lineupPlayers)
    .innerJoin(players, eq(players.id, lineupPlayers.playerId))
    .where(
      inArray(
        lineupPlayers.lineupId,
        rows.map((r) => r.lineup.id),
      ),
    )
    .orderBy(asc(lineupPlayers.id));

  for (const { lineup, team } of rows) {
    const side = sideOf(lineup.teamId, m);
    if (!side) continue;
    const mine = playerRows
      .filter((p) => p.lp.lineupId === lineup.id)
      .map((p) => ({
        starter: p.lp.isStarter,
        dto: {
          playerId: p.lp.playerId,
          name: p.name,
          number: p.lp.shirtNumber,
          position: p.lp.position,
          grid: p.lp.grid,
        },
      }));
    const dto: LineupDTO = {
      team: club(team),
      formation: lineup.formation,
      coachName: lineup.coachName,
      kitPrimaryColor: lineup.kitPrimaryColor,
      kitNumberColor: lineup.kitNumberColor,
      starters: mine.filter((p) => p.starter).map((p) => p.dto),
      substitutes: mine.filter((p) => !p.starter).map((p) => p.dto),
    };
    result[side] = dto;
  }
  return result;
}
