/**
 * Ponto único para as regras de uma competição gravada: acha a entrada do
 * catálogo (`leagueCatalog.ts`, pelo ID da API-Football ou pelo nome) e a regra da
 * temporada (`rules.ts` e `data/estaduais.json`).
 */
import type { StandingZoneInfo } from '@pf/shared';
import type { Tiebreak } from '../../domain/standings';
import { apiFootballId, findCatalogEntry, type CatalogEntry } from './leagueCatalog';
import { rulesForSlug, type CompetitionRules } from './rules';

/** IDs na API-Football das competições que já estavam no projeto (atalho para scripts e testes). */
export const LEAGUES = {
  brasileirao: '71',
  serieB: '72',
  premierLeague: '39',
  laLiga: '140',
  serieA: '135',
  bundesliga: '78',
  ligue1: '61',
  libertadores: '13',
  championsLeague: '2',
} as const;

export interface CompetitionRef {
  provider: string;
  externalId: string;
  /** Nome gravado (casa com o catálogo quando o ID ainda não foi descoberto). */
  name?: string | null;
  /** ISO alfa-2 do país gravado (null nas continentais). */
  countryCode?: string | null;
  /** País como o provedor escreve (na importação). */
  countryName?: string | null;
}

export interface ResolvedCompetition {
  entry: CatalogEntry | null;
  rules: CompetitionRules;
}

export function resolveCompetition(ref: CompetitionRef, season: string): ResolvedCompetition {
  const entry = findCatalogEntry(ref);
  return { entry, rules: rulesForSlug(entry?.slug ?? null, season) };
}

/** Atalho dos testes e scripts: só provedor e ID. Sem temporada, vale a regra padrão. */
const byId = (provider: string, externalId: string, season = '') =>
  resolveCompetition({ provider, externalId }, season).rules;

/** Faixas de uma temporada: a regra própria dela, senão a da competição. */
export const standingZones = (provider: string, externalId: string, season: string) =>
  byId(provider, externalId, season).zones;

/** Faixas de cada grupo (ou conferência). */
export const groupZones = (provider: string, externalId: string, season = '') =>
  byId(provider, externalId, season).groups?.zones ?? [];

export const tiebreaksFor = (provider: string, externalId: string, season = '') =>
  byId(provider, externalId, season).tiebreaks;

/** Faixa de uma posição (null fora das faixas). */
export const zoneAt = (zones: StandingZoneInfo[], position: number) =>
  zones.find((z) => position >= z.from && position <= z.to) ?? null;

const TIEBREAK_WORDS: Record<Tiebreak, string> = {
  wins: 'vitórias',
  goalDifference: 'saldo',
  goalsFor: 'gols marcados',
  awayGoalsFor: 'gols fora de casa',
  headToHead: 'confronto direto',
  headToHeadPair: 'confronto direto (só entre dois)',
  headToHeadGoals: 'gols no confronto direto',
  awayWins: 'vitórias fora de casa',
  awayGoalDifference: 'saldo fora de casa',
  homeGoalsFor: 'gols em casa',
  homeGoalDifference: 'saldo em casa',
  opponentsPoints: 'pontos dos adversários',
  opponentsGoalDifference: 'saldo dos adversários',
  opponentsGoalsFor: 'gols dos adversários',
};

/** "Desempate por confronto direto, saldo e gols marcados." */
export function tiebreakText(tiebreaks: Tiebreak[]) {
  const words = tiebreaks.map((t) => TIEBREAK_WORDS[t]);
  const list =
    words.length > 1 ? `${words.slice(0, -1).join(', ')} e ${words.at(-1)}` : (words[0] ?? '');
  return `Desempate por ${list}.`;
}

export const tiebreakNote = (provider: string, externalId: string, season = '') =>
  tiebreakText(tiebreaksFor(provider, externalId, season));

export { apiFootballId };
