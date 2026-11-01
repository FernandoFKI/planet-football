import type { HeadToHeadDTO, MatchSummaryDTO } from '@pf/shared';

/**
 * Resume o confronto a partir das partidas entre os dois clubes. Conta vitórias
 * pelo clube (não pelo mando): uma vitória do Vasco fora de casa ainda é do Vasco.
 * A própria partida (`currentId`) e jogos não encerrados ficam de fora.
 */
export function summarizeHeadToHead(
  all: MatchSummaryDTO[],
  homeId: number,
  awayId: number,
  currentId: number,
  limit = 6,
): HeadToHeadDTO {
  const past = all.filter(
    (m) =>
      m.id !== currentId &&
      m.status === 'FINISHED' &&
      m.homeScore !== null &&
      m.awayScore !== null &&
      ((m.home.id === homeId && m.away.id === awayId) ||
        (m.home.id === awayId && m.away.id === homeId)),
  );
  const out: HeadToHeadDTO = {
    played: past.length,
    homeWins: 0,
    draws: 0,
    awayWins: 0,
    homeGoals: 0,
    awayGoals: 0,
    matches: [...past]
      .sort((a, b) => b.scheduledAtUtc.localeCompare(a.scheduledAtUtc))
      .slice(0, limit),
  };
  for (const m of past) {
    const mine = m.home.id === homeId ? m.homeScore! : m.awayScore!;
    const theirs = m.home.id === homeId ? m.awayScore! : m.homeScore!;
    out.homeGoals += mine;
    out.awayGoals += theirs;
    if (mine > theirs) out.homeWins++;
    else if (mine < theirs) out.awayWins++;
    else out.draws++;
  }
  return out;
}
