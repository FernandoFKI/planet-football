/**
 * Copas (Libertadores, Champions, Copa do Brasil, estaduais): grupos e mata-mata,
 * calculados das partidas. Funções puras.
 *
 * Grupos: os clubes que jogaram entre si na fase de grupos (componentes do grafo
 * de partidas). O nome oficial ("Grupo A") vem de `season_groups`, quando a
 * importação o trouxe; sem ele, "Grupo 1", "Grupo 2"... pela ordem do primeiro
 * jogo. A tabela usa os critérios da competição (`tiebreaksFor`).
 *
 * Mata-mata: cada confronto junta os jogos das mesmas duas equipes na mesma fase
 * (ida e volta, ou jogo único na final). Classifica quem fizer mais gols no
 * agregado; empatado, quem venceu nos pênaltis do último jogo. Gols fora de casa
 * não desempatam (a Conmebol acabou com a regra em 2022, a UEFA em 2021 e a CBF não
 * usa). Prorrogação, quando há (final), já está no placar do provedor.
 *
 * Regras por fase (`KnockoutRules`, do catálogo da competição):
 * - `away`: jogo único empatado classifica o visitante (1ª fase da Copa do Brasil,
 *   em que o mais bem colocado no ranking da CBF joga fora).
 * - `betterPlaced`: agregado empatado classifica quem fez a melhor campanha na
 *   primeira fase (semifinais do Carioca e mata-mata do Mineiro de 2024).
 * - `bestOf`: série de N jogos (1ª rodada dos playoffs da MLS, melhor de 3): passa
 *   quem vencer mais jogos; jogo empatado é decidido nos pênaltis.
 *
 * Grupos por pertença (`membershipTables`): Paulistão e Mineiro (cada clube
 * enfrenta os dos OUTROS grupos) e conferências da MLS. A tabela de cada grupo usa
 * todos os jogos do clube na fase, não só os jogos entre os do grupo.
 */
import { roundOrder, roundStage } from './rounds';
import {
  computeTable,
  pairKey,
  type FinishedMatch,
  type Tiebreak,
  type TableRow,
} from './standings';

export interface CupMatch {
  id: number;
  homeTeamId: number;
  awayTeamId: number;
  homeScore: number | null;
  awayScore: number | null;
  homePenalties: number | null;
  awayPenalties: number | null;
  status: string;
  round: string | null;
  scheduledAtUtc: Date;
}

export interface GroupTable {
  name: string;
  /** Nome inventado pela ordem ("Grupo 1"), sem o oficial do provedor. */
  provisional: boolean;
  rows: TableRow[];
}

const finished = (m: CupMatch): m is CupMatch & { homeScore: number; awayScore: number } =>
  m.status === 'FINISHED' && m.homeScore !== null && m.awayScore !== null;

export function groupTables(
  matches: CupMatch[],
  /** Grupo oficial de cada clube (de `season_groups`). */
  groupOf: Map<number, string> = new Map(),
  nameOf: (id: number) => string = String,
  tiebreaks: Tiebreak[] = ['goalDifference', 'goalsFor', 'awayGoalsFor'],
): GroupTable[] {
  const games = matches.filter((m) => roundStage(m.round) === 'GROUP');
  if (!games.length) return [];

  // componentes: quem jogou com quem
  const parent = new Map<number, number>();
  const find = (x: number): number => {
    if (!parent.has(x)) parent.set(x, x);
    const p = parent.get(x)!;
    if (p === x) return x;
    const root = find(p);
    parent.set(x, root);
    return root;
  };
  for (const m of games) parent.set(find(m.homeTeamId), find(m.awayTeamId));
  // com o calendário incompleto (só a 1ª rodada), o grupo oficial junta quem ainda
  // não se enfrentou; sem isso, "Grupo A" apareceria duas vezes com 2 clubes cada
  const firstOfGroup = new Map<string, number>();
  for (const id of [...parent.keys()]) {
    const name = groupOf.get(id);
    if (!name) continue;
    const other = firstOfGroup.get(name);
    if (other === undefined) firstOfGroup.set(name, id);
    else parent.set(find(id), find(other));
  }

  const components = new Map<number, { teams: Set<number>; first: number }>();
  for (const m of games) {
    const root = find(m.homeTeamId);
    const c = components.get(root) ?? { teams: new Set<number>(), first: Infinity };
    c.teams.add(m.homeTeamId).add(m.awayTeamId);
    c.first = Math.min(c.first, m.scheduledAtUtc.getTime());
    components.set(root, c);
  }

  const groups = [...components.values()].map((c) => {
    const names = new Set([...c.teams].map((id) => groupOf.get(id)).filter(Boolean));
    const official = names.size === 1 ? [...names][0]! : null;
    return { ...c, official };
  });
  groups.sort(
    (a, b) =>
      (a.official && b.official ? a.official.localeCompare(b.official, 'pt-BR') : 0) ||
      a.first - b.first,
  );

  return groups.map((g, i) => {
    const own = games.filter((m) => g.teams.has(m.homeTeamId));
    const pendingPairs = new Set(
      own
        .filter((m) => m.status !== 'FINISHED' && m.status !== 'CANCELLED')
        .map((m) => pairKey(m.homeTeamId, m.awayTeamId)),
    );
    const rows = computeTable(
      own.filter(finished) as FinishedMatch[],
      [...g.teams],
      nameOf,
      tiebreaks,
      { pendingPairs },
    );
    return { name: g.official ?? `Grupo ${i + 1}`, provisional: !g.official, rows };
  });
}

/** Desempate de um confronto empatado (no agregado ou no jogo único). */
export type DrawRule = 'penalties' | 'away' | 'betterPlaced';

export interface KnockoutRules {
  /** Regra de empate por fase (nome em português, ex.: "Primeira fase"); padrão: pênaltis. */
  onDraw?: Record<string, DrawRule>;
  /** Fases decididas em série de N jogos (vence quem ganhar mais jogos). */
  bestOf?: Record<string, number>;
  /** Posição de cada clube na primeira fase (para `betterPlaced`). */
  rank?: Map<number, number>;
}

/**
 * Tabelas dos grupos por pertença: uma tabela com todos os jogos da fase, cortada
 * pelo grupo de cada clube (a ordem dentro do grupo é a da tabela geral).
 * Clubes sem grupo ficam de fora; sem nenhum grupo conhecido, devolve vazio.
 */
export function membershipTables(
  table: TableRow[],
  groupOf: Map<number, string>,
): { name: string; rows: TableRow[] }[] {
  const groups = new Map<string, TableRow[]>();
  for (const row of table) {
    const name = groupOf.get(row.teamId);
    if (!name) continue;
    groups.set(name, [...(groups.get(name) ?? []), row]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
    .map(([name, rows]) => ({ name, rows }));
}

export interface Tie {
  round: string;
  /** Mandante do primeiro jogo e o adversário. */
  teamA: number;
  teamB: number;
  /** Jogos do confronto, do primeiro ao último. */
  legs: CupMatch[];
  /** Gols no agregado [A, B], contando só os jogos encerrados; null sem jogo encerrado. */
  aggregate: [number, number] | null;
  /** Pênaltis do último jogo [A, B], quando houve. */
  penalties: [number, number] | null;
  /** Quem passou; null enquanto falta jogo ou sem dado para decidir. */
  winnerId: number | null;
  /** Série (melhor de N): `aggregate` conta jogos vencidos, não gols. */
  series: boolean;
  /** Como o empate foi (ou será) desfeito, quando não é nos pênaltis. */
  drawRule: DrawRule;
}

export interface KnockoutRound {
  round: string;
  ties: Tie[];
}

/** Fases preliminares e mata-mata, na ordem da competição. */
export function knockoutRounds(matches: CupMatch[], rules: KnockoutRules = {}): KnockoutRound[] {
  const byRound = new Map<string, Map<string, CupMatch[]>>();
  for (const m of matches) {
    const stage = roundStage(m.round);
    if ((stage !== 'KNOCKOUT' && stage !== 'QUALIFYING') || !m.round) continue;
    const pairs = byRound.get(m.round) ?? new Map<string, CupMatch[]>();
    const key = pairKey(m.homeTeamId, m.awayTeamId);
    pairs.set(key, [...(pairs.get(key) ?? []), m]);
    byRound.set(m.round, pairs);
  }
  return [...byRound.entries()]
    .sort(([a], [b]) => roundOrder(a) - roundOrder(b))
    .map(([round, pairs]) => ({
      round,
      ties: [...pairs.values()]
        .map((legs) => resolveTie(round, legs, rules))
        .sort((a, b) => a.legs[0].scheduledAtUtc.getTime() - b.legs[0].scheduledAtUtc.getTime()),
    }));
}

export function resolveTie(round: string, games: CupMatch[], rules: KnockoutRules = {}): Tie {
  const bestOf = rules.bestOf?.[round];
  const drawRule = rules.onDraw?.[round] ?? 'penalties';
  if (bestOf) return resolveSeries(round, games, bestOf);
  const legs = [...games]
    .filter((m) => m.status !== 'CANCELLED')
    .sort((a, b) => a.scheduledAtUtc.getTime() - b.scheduledAtUtc.getTime());
  const first = legs[0] ?? games[0];
  const teamA = first.homeTeamId;
  const teamB = first.awayTeamId;
  const done = legs.filter(finished);
  let aggregate: [number, number] | null = null;
  if (done.length) {
    aggregate = [0, 0];
    for (const m of done) {
      const aHome = m.homeTeamId === teamA;
      aggregate[0] += aHome ? m.homeScore : m.awayScore;
      aggregate[1] += aHome ? m.awayScore : m.homeScore;
    }
  }
  const last = legs.at(-1);
  const penalties: [number, number] | null =
    last && last.homePenalties !== null && last.awayPenalties !== null
      ? last.homeTeamId === teamA
        ? [last.homePenalties, last.awayPenalties]
        : [last.awayPenalties, last.homePenalties]
      : null;

  let winnerId: number | null = null;
  const complete = legs.length > 0 && done.length === legs.length;
  if (complete && aggregate) {
    if (aggregate[0] !== aggregate[1]) winnerId = aggregate[0] > aggregate[1] ? teamA : teamB;
    else if (penalties && penalties[0] !== penalties[1])
      winnerId = penalties[0] > penalties[1] ? teamA : teamB;
    else if (drawRule === 'away' && legs.length === 1) winnerId = legs[0].awayTeamId;
    else if (drawRule === 'betterPlaced') {
      const [ra, rb] = [rules.rank?.get(teamA), rules.rank?.get(teamB)];
      if (ra !== undefined && rb !== undefined && ra !== rb) winnerId = ra < rb ? teamA : teamB;
    }
  }
  return {
    round,
    teamA,
    teamB,
    legs,
    aggregate,
    penalties,
    winnerId,
    series: false,
    drawRule,
  };
}

/** Série de N jogos: conta vitórias (empate vai aos pênaltis daquele jogo). */
function resolveSeries(round: string, games: CupMatch[], bestOf: number): Tie {
  const legs = [...games]
    .filter((m) => m.status !== 'CANCELLED')
    .sort((a, b) => a.scheduledAtUtc.getTime() - b.scheduledAtUtc.getTime());
  const first = legs[0] ?? games[0];
  const teamA = first.homeTeamId;
  const teamB = first.awayTeamId;
  const done = legs.filter(finished);
  const wins: [number, number] = [0, 0];
  for (const m of done) {
    let homeWon: boolean | null = null;
    if (m.homeScore !== m.awayScore) homeWon = m.homeScore > m.awayScore;
    else if (
      m.homePenalties !== null &&
      m.awayPenalties !== null &&
      m.homePenalties !== m.awayPenalties
    )
      homeWon = m.homePenalties > m.awayPenalties;
    if (homeWon === null) continue;
    const winner = homeWon ? m.homeTeamId : m.awayTeamId;
    wins[winner === teamA ? 0 : 1]++;
  }
  const need = Math.floor(bestOf / 2) + 1;
  const winnerId = wins[0] >= need ? teamA : wins[1] >= need ? teamB : null;
  return {
    round,
    teamA,
    teamB,
    legs,
    aggregate: done.length ? wins : null,
    penalties: null,
    winnerId,
    series: true,
    drawRule: 'penalties',
  };
}
