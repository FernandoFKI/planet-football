/**
 * Classificação calculada a partir das partidas encerradas. Função pura.
 *
 * Critérios: pontos e, no empate, os de cada liga (`TIEBREAKS`): o Brasileirão
 * olha vitórias antes do saldo; a Premier League, saldo e gols marcados.
 * Confronto direto e cartões, usados só em empates raros, ficam de fora
 * porque exigiriam dados que nem sempre temos.
 */
import type { FormResult } from '@pf/shared';

export interface FinishedMatch {
  homeTeamId: number;
  awayTeamId: number;
  homeScore: number;
  awayScore: number;
  scheduledAtUtc: Date;
}

export interface TableRow {
  teamId: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: FormResult[];
}

const POINTS = { W: 3, D: 1, L: 0 } as const;

export type Tiebreak = 'wins' | 'goalDifference' | 'goalsFor';

/** Desempate do Brasileirão (padrão quando a liga não define o seu). */
export const BRAZIL_TIEBREAKS: Tiebreak[] = ['wins', 'goalDifference', 'goalsFor'];

export function computeTable(
  matches: FinishedMatch[],
  /** Times que aparecem mesmo sem jogos (ex.: início da temporada). */
  teamIds: number[] = [],
  /** Nome para desempate final estável (ordem alfabética). */
  nameOf: (id: number) => string = (id) => String(id),
  /** Critérios depois dos pontos, em ordem. */
  tiebreaks: Tiebreak[] = BRAZIL_TIEBREAKS,
): TableRow[] {
  const rows = new Map<number, TableRow & { results: { at: number; r: FormResult }[] }>();
  const row = (teamId: number) => {
    let r = rows.get(teamId);
    if (!r) {
      r = {
        teamId,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        points: 0,
        form: [],
        results: [],
      };
      rows.set(teamId, r);
    }
    return r;
  };
  for (const id of teamIds) row(id);

  for (const m of matches) {
    const sides = [
      { team: row(m.homeTeamId), gf: m.homeScore, ga: m.awayScore },
      { team: row(m.awayTeamId), gf: m.awayScore, ga: m.homeScore },
    ];
    for (const { team, gf, ga } of sides) {
      const r: FormResult = gf > ga ? 'W' : gf === ga ? 'D' : 'L';
      team.played++;
      team.goalsFor += gf;
      team.goalsAgainst += ga;
      team.points += POINTS[r];
      if (r === 'W') team.wins++;
      else if (r === 'D') team.draws++;
      else team.losses++;
      team.results.push({ at: m.scheduledAtUtc.getTime(), r });
    }
  }

  return [...rows.values()]
    .map(({ results, ...r }) => ({
      ...r,
      goalDifference: r.goalsFor - r.goalsAgainst,
      form: results
        .sort((a, b) => a.at - b.at)
        .slice(-5)
        .map((x) => x.r),
    }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        tiebreaks.reduce((d, k) => d || b[k] - a[k], 0) ||
        nameOf(a.teamId).localeCompare(nameOf(b.teamId), 'pt-BR'),
    );
}
