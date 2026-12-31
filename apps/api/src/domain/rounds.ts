/**
 * Fases e rodadas. O provedor manda a rodada em inglês ("Regular Season - 12",
 * "Group Stage - 3", "Round of 16", "Relegation Round"); o banco guarda o nome em
 * português ("Rodada 12", "Grupos, rodada 3", "Oitavas de final") e estas funções
 * dizem de que fase ela é. Funções puras.
 *
 * Nomes novos da etapa "Mundo — fase 2" (Champions no formato de 2024/25, MLS,
 * segunda fase da Série C, playoffs de acesso): a API-Football só documenta que a
 * fase de liga da Champions começa com "League Stage"; os outros textos seguem o
 * padrão dos já vistos e ficam **a confirmar** na primeira importação (o
 * `import:season` lista as rodadas que não reconheceu, para entrarem aqui).
 */

export type RoundStage =
  /** Pontos corridos (e a fase de liga da Champions): conta na classificação. */
  | 'LEAGUE'
  /** Fase de grupos (Libertadores, 2ª fase da Série C): conta na tabela do grupo. */
  | 'GROUP'
  /** Fases preliminares antes dos grupos (e as primeiras fases da Copa do Brasil). */
  | 'QUALIFYING'
  /** Mata-mata depois dos grupos (ou da fase de liga). */
  | 'KNOCKOUT'
  /** Playoff de rebaixamento/acesso (Bundesliga, Ligue 1, Championship): fora da tabela. */
  | 'PLAYOFF'
  | 'OTHER';

/** Mata-mata, da fase mais cedo à final (a ordem também ordena a lista de rodadas). */
const KNOCKOUT: [RegExp, string][] = [
  // MLS: 8º x 9º de cada conferência; depois, melhor de 3 jogos
  [/^wild ?card( round)?$/i, 'Wild card'],
  [/^round one$/i, 'Primeira rodada dos playoffs'],
  [/^round of 32$/i, 'Dezesseis avos de final'],
  // Champions desde 2024/25: 9º a 24º da fase de liga
  [/^knockout round play-?offs?$/i, 'Playoff do mata-mata'],
  [/^round of 16$|^8th finals$/i, 'Oitavas de final'],
  [/^conference semi-?finals?$/i, 'Semifinal de conferência'],
  [/^quarter-?finals?$/i, 'Quartas de final'],
  [/^conference finals?$/i, 'Final de conferência'],
  [/^semi-?finals?$/i, 'Semifinal'],
  [/^3rd place( final)?$/i, 'Disputa de terceiro lugar'],
  [/^final$|^mls cup( final)?$/i, 'Final'],
];
const KNOCKOUT_LABELS = KNOCKOUT.map(([, label]) => label);

const QUALIFYING: [RegExp, string][] = [
  [/^preliminary round$/i, 'Fase preliminar'],
  [/^1st (qualifying )?round$/i, 'Primeira fase'],
  [/^2nd (qualifying )?round$/i, 'Segunda fase'],
  [/^3rd (qualifying )?round$/i, 'Terceira fase'],
  // Champions: última fase antes da fase de liga
  [/^play-?offs?$/i, 'Playoff de classificação'],
];
const QUALIFYING_LABELS = QUALIFYING.map(([, label]) => label);

// só playoff de rebaixamento/acesso ("Knockout Round Play-offs" de copa não é)
const RELEGATION_RE = /relegation|rebaixamento/i;
const PROMOTION_RE = /promotion|acesso/i;
export const PLAYOFF_LABEL = 'Playoff de rebaixamento';
export const PROMOTION_PLAYOFF_LABEL = 'Playoff de acesso';

/** "Segunda fase, rodada 3": grupos da segunda fase (Série C), depois dos pontos corridos. */
const SECOND_PHASE = /^Segunda fase, rodada (\d+)$/;

/** Nome em português da rodada do provedor (texto desconhecido fica como veio). */
export function roundLabel(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const text = raw.trim();
  const league = /^(?:Regular Season|1st Phase|First Stage) - (\d+)$/i.exec(text);
  if (league) return `Rodada ${league[1]}`;
  // Champions 2024/25: "League Stage - 1" a "League Stage - 8" (doc. da API-Football)
  const leaguePhase = /^League Stage - (\d+)$/i.exec(text);
  if (leaguePhase) return `Fase de liga, rodada ${leaguePhase[1]}`;
  const group = /^Group Stage - (\d+)$/i.exec(text);
  if (group) return `Grupos, rodada ${group[1]}`;
  const second = /^(?:2nd|Second) (?:Phase|Stage|Round) - (\d+)$/i.exec(text);
  if (second) return `Segunda fase, rodada ${second[1]}`;
  for (const [re, label] of [...KNOCKOUT, ...QUALIFYING]) if (re.test(text)) return label;
  if (RELEGATION_RE.test(text)) return PLAYOFF_LABEL;
  if (PROMOTION_RE.test(text)) return PROMOTION_PLAYOFF_LABEL;
  return text;
}

/** Fase de uma rodada já gravada (aceita também o texto do provedor). */
export function roundStage(round: string | null | undefined): RoundStage {
  const label = roundLabel(round);
  if (label === null || /^(?:Rodada|Fase de liga, rodada) \d+$/.test(label)) return 'LEAGUE';
  if (/^Grupos, rodada \d+$/.test(label) || SECOND_PHASE.test(label)) return 'GROUP';
  if (KNOCKOUT_LABELS.includes(label)) return 'KNOCKOUT';
  if (QUALIFYING_LABELS.includes(label)) return 'QUALIFYING';
  if (label === PLAYOFF_LABEL || label === PROMOTION_PLAYOFF_LABEL) return 'PLAYOFF';
  return 'OTHER';
}

/** A partida entra na classificação de pontos corridos? (sem rodada: sim, dados antigos) */
export const countsInLeagueTable = (round: string | null | undefined) =>
  roundStage(round) === 'LEAGUE';

/** Rodadas do provedor que nenhuma regra reconhece (o import avisa, para entrarem aqui). */
export const unknownRounds = (rounds: (string | null | undefined)[]) =>
  [...new Set(rounds.filter((r): r is string => !!r && roundStage(r) === 'OTHER'))].sort();

/**
 * Ordem das rodadas na lista: preliminares, grupos ou rodadas pela numeração,
 * segunda fase, mata-mata pela fase, playoff no fim.
 */
export function roundOrder(round: string): number {
  const stage = roundStage(round);
  const label = roundLabel(round)!;
  const n = Number(/(\d+)\s*$/.exec(label)?.[1] ?? 0);
  switch (stage) {
    case 'QUALIFYING':
      return 100 + QUALIFYING_LABELS.indexOf(label);
    case 'LEAGUE':
      return 1000 + n;
    case 'GROUP':
      return (SECOND_PHASE.test(label) ? 3000 : 1000) + n;
    case 'KNOCKOUT':
      return 5000 + KNOCKOUT_LABELS.indexOf(label);
    case 'PLAYOFF':
      return 8000 + (label === PROMOTION_PLAYOFF_LABEL ? 1 : 0);
    default:
      return 9000;
  }
}
