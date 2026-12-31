/**
 * Classificação calculada a partir das partidas encerradas. Função pura.
 *
 * Critérios: pontos e, no empate, os de cada liga (`TIEBREAKS` em
 * catalog/competitions.ts): o Brasileirão olha vitórias antes do saldo; a Premier
 * League, saldo e gols; Espanha e Itália, o confronto direto antes do saldo.
 *
 * Confronto direto (`headToHead`): mini-tabela só com os jogos entre os times
 * empatados (pontos, depois saldo nesses jogos). Como nos regulamentos, só vale
 * quando todos os jogos entre eles já aconteceram (`pendingPairs`); antes disso, o
 * critério é pulado. Com 3 ou mais empatados, a mini-tabela vale para o grupo todo
 * e quem continuar empatado segue para o próximo critério (sem reaplicar o
 * confronto entre os que sobraram). No Brasil (`headToHeadPair`), o confronto
 * direto só vale entre dois clubes, como dizem os regulamentos da CBF.
 *
 * Fase de liga da Champions (2024/25, art. 18 do regulamento da UEFA): sem
 * confronto direto (nem todos se enfrentam); depois de saldo, gols, gols fora,
 * vitórias e vitórias fora, vale o desempenho somado dos adversários
 * (`opponents*`), só quando a fase acabou (`phaseComplete`).
 *
 * MLS (2024): vitórias, saldo, gols, depois saldo e gols fora e em casa.
 *
 * Cartões (fair play), coeficiente e sorteio ficam de fora: depois de tudo, vale
 * a ordem alfabética.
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
  /** Gols marcados fora de casa (desempate na Libertadores e na Bundesliga). */
  awayGoalsFor: number;
  /** Fora de casa: gols sofridos e vitórias (Champions, MLS). */
  awayGoalsAgainst: number;
  awayWins: number;
  /** Em casa: gols marcados e sofridos (MLS). */
  homeGoalsFor: number;
  homeGoalsAgainst: number;
  form: FormResult[];
}

const POINTS = { W: 3, D: 1, L: 0 } as const;

export type Tiebreak =
  | 'wins'
  | 'goalDifference'
  | 'goalsFor'
  | 'awayGoalsFor'
  /** Pontos e saldo nos jogos entre os empatados. */
  | 'headToHead'
  /** Como `headToHead`, mas só com 2 empatados (Brasil: "somente entre dois clubes"). */
  | 'headToHeadPair'
  /** Gols marcados nos jogos entre os empatados (Ligue 1). */
  | 'headToHeadGoals'
  /** Vitórias fora de casa (Champions). */
  | 'awayWins'
  /** Saldo fora, gols e saldo em casa (MLS). */
  | 'awayGoalDifference'
  | 'homeGoalsFor'
  | 'homeGoalDifference'
  /** Soma dos adversários enfrentados: pontos, saldo e gols (Champions, fim da fase). */
  | 'opponentsPoints'
  | 'opponentsGoalDifference'
  | 'opponentsGoalsFor';

const OPPONENTS: Tiebreak[] = ['opponentsPoints', 'opponentsGoalDifference', 'opponentsGoalsFor'];

/**
 * Desempate do Brasileirão (REC da CBF de 2024: vitórias, saldo, gols, confronto
 * direto só entre dois clubes, cartões, sorteio). Também é o padrão de quem não
 * tem regra confirmada: pontos, vitórias, saldo e gols.
 */
export const BRAZIL_TIEBREAKS: Tiebreak[] = [
  'wins',
  'goalDifference',
  'goalsFor',
  'headToHeadPair',
];
/** Critério padrão de quem ainda não tem regulamento confirmado ("a confirmar"). */
export const DEFAULT_TIEBREAKS: Tiebreak[] = ['wins', 'goalDifference', 'goalsFor'];

/** "3-7" (menor id primeiro): par de times, para saber se ainda falta jogo entre eles. */
export const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

export interface TableOptions {
  /** Pares (`pairKey`) que ainda têm jogo por fazer: sem eles, o confronto direto não vale. */
  pendingPairs?: Set<string>;
  /**
   * A fase acabou (nenhum jogo pendente)? Os critérios dos adversários
   * (`opponents*`) só valem no fim; antes, a UEFA passa direto à ordem alfabética.
   */
  phaseComplete?: boolean;
}

export function computeTable(
  matches: FinishedMatch[],
  /** Times que aparecem mesmo sem jogos (ex.: início da temporada). */
  teamIds: number[] = [],
  /** Nome para desempate final estável (ordem alfabética). */
  nameOf: (id: number) => string = (id) => String(id),
  /** Critérios depois dos pontos, em ordem. */
  tiebreaks: Tiebreak[] = BRAZIL_TIEBREAKS,
  options: TableOptions = {},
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
        awayGoalsFor: 0,
        awayGoalsAgainst: 0,
        awayWins: 0,
        homeGoalsFor: 0,
        homeGoalsAgainst: 0,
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
      { team: row(m.homeTeamId), gf: m.homeScore, ga: m.awayScore, away: false },
      { team: row(m.awayTeamId), gf: m.awayScore, ga: m.homeScore, away: true },
    ];
    for (const { team, gf, ga, away } of sides) {
      const r: FormResult = gf > ga ? 'W' : gf === ga ? 'D' : 'L';
      team.played++;
      team.goalsFor += gf;
      team.goalsAgainst += ga;
      if (away) {
        team.awayGoalsFor += gf;
        team.awayGoalsAgainst += ga;
        if (r === 'W') team.awayWins++;
      } else {
        team.homeGoalsFor += gf;
        team.homeGoalsAgainst += ga;
      }
      team.points += POINTS[r];
      if (r === 'W') team.wins++;
      else if (r === 'D') team.draws++;
      else team.losses++;
      team.results.push({ at: m.scheduledAtUtc.getTime(), r });
    }
  }

  const table: TableRow[] = [...rows.values()].map(({ results, ...r }) => ({
    ...r,
    goalDifference: r.goalsFor - r.goalsAgainst,
    form: results
      .sort((a, b) => a.at - b.at)
      .slice(-5)
      .map((x) => x.r),
  }));

  const opponents = tiebreaks.some((t) => OPPONENTS.includes(t))
    ? opponentTotals(table, matches)
    : null;

  // pontos primeiro; depois cada critério separa só quem continua empatado
  let groups = splitBy(table, (r) => [r.points]);
  for (const criterion of tiebreaks) {
    groups = groups.flatMap((g) => {
      if (g.length < 2) return [g];
      if (
        criterion === 'headToHead' ||
        criterion === 'headToHeadGoals' ||
        criterion === 'headToHeadPair'
      ) {
        if (criterion === 'headToHeadPair' && g.length !== 2) return [g];
        const mini = miniTable(g, matches, options.pendingPairs);
        if (!mini) return [g];
        return splitBy(g, (r) => {
          const x = mini.get(r.teamId)!;
          return criterion === 'headToHeadGoals' ? [x.goalsFor] : [x.points, x.goalDifference];
        });
      }
      if (OPPONENTS.includes(criterion)) {
        if (!options.phaseComplete || !opponents) return [g];
        return splitBy(g, (r) => [opponents.get(r.teamId)![criterion as Opponent]]);
      }
      return splitBy(g, (r) => [value(r, criterion as Simple)]);
    });
  }
  return groups.flatMap((g) =>
    [...g].sort((a, b) => nameOf(a.teamId).localeCompare(nameOf(b.teamId), 'pt-BR')),
  );
}

type Opponent = 'opponentsPoints' | 'opponentsGoalDifference' | 'opponentsGoalsFor';
type Simple = Exclude<Tiebreak, Opponent | 'headToHead' | 'headToHeadGoals' | 'headToHeadPair'>;

/** Valor de um critério simples (maior é melhor). */
function value(r: TableRow, criterion: Simple): number {
  switch (criterion) {
    case 'awayGoalDifference':
      return r.awayGoalsFor - r.awayGoalsAgainst;
    case 'homeGoalDifference':
      return r.homeGoalsFor - r.homeGoalsAgainst;
    default:
      return r[criterion];
  }
}

/**
 * Soma de pontos, saldo e gols dos adversários que cada clube enfrentou na fase
 * (cada adversário conta uma vez, como no art. 18 do regulamento da Champions).
 */
function opponentTotals(table: TableRow[], matches: FinishedMatch[]) {
  const byId = new Map(table.map((r) => [r.teamId, r]));
  const faced = new Map<number, Set<number>>(table.map((r) => [r.teamId, new Set<number>()]));
  for (const m of matches) {
    faced.get(m.homeTeamId)?.add(m.awayTeamId);
    faced.get(m.awayTeamId)?.add(m.homeTeamId);
  }
  const out = new Map<number, Record<Opponent, number>>();
  for (const [teamId, set] of faced) {
    const sum = { opponentsPoints: 0, opponentsGoalDifference: 0, opponentsGoalsFor: 0 };
    for (const id of set) {
      const o = byId.get(id);
      if (!o) continue;
      sum.opponentsPoints += o.points;
      sum.opponentsGoalDifference += o.goalDifference;
      sum.opponentsGoalsFor += o.goalsFor;
    }
    out.set(teamId, sum);
  }
  return out;
}

/** Ordena por chave (maior primeiro, posição a posição) e agrupa as iguais. */
function splitBy(rows: TableRow[], key: (r: TableRow) => number[]): TableRow[][] {
  const keyed = rows.map((r) => ({ r, k: key(r) }));
  keyed.sort((a, b) => {
    for (let i = 0; i < a.k.length; i++) if (b.k[i] !== a.k[i]) return b.k[i] - a.k[i];
    return 0;
  });
  const out: TableRow[][] = [];
  let last: number[] | null = null;
  for (const { r, k } of keyed) {
    if (last && k.every((v, i) => v === last![i])) out.at(-1)!.push(r);
    else out.push([r]);
    last = k;
  }
  return out;
}

/**
 * Mini-tabela dos jogos entre os times do grupo. Null quando o confronto direto
 * ainda não vale: falta jogo entre algum par, ou algum par nunca se enfrentou.
 */
function miniTable(group: TableRow[], matches: FinishedMatch[], pending?: Set<string>) {
  const ids = new Set(group.map((r) => r.teamId));
  const played = new Set<string>();
  const mini = new Map<number, { points: number; goalDifference: number; goalsFor: number }>(
    group.map((r) => [r.teamId, { points: 0, goalDifference: 0, goalsFor: 0 }]),
  );
  for (const m of matches) {
    if (!ids.has(m.homeTeamId) || !ids.has(m.awayTeamId)) continue;
    played.add(pairKey(m.homeTeamId, m.awayTeamId));
    const home = mini.get(m.homeTeamId)!;
    const away = mini.get(m.awayTeamId)!;
    home.goalsFor += m.homeScore;
    away.goalsFor += m.awayScore;
    home.goalDifference += m.homeScore - m.awayScore;
    away.goalDifference += m.awayScore - m.homeScore;
    if (m.homeScore > m.awayScore) home.points += 3;
    else if (m.homeScore < m.awayScore) away.points += 3;
    else {
      home.points += 1;
      away.points += 1;
    }
  }
  const list = [...ids];
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const key = pairKey(list[i], list[j]);
      if (!played.has(key) || pending?.has(key)) return null;
    }
  return mini;
}
