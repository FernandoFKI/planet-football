import type { MatchSnapshot, PlanetMatch, PlanetTeam } from '../../domain/models';

export type SnapshotResult =
  | { ok: true; snapshot: MatchSnapshot }
  /** `budget`: parou por falta de cota (o resto da lista nem foi pedido). */
  | { ok: false; externalId: string; reason: string; budget?: boolean };

/**
 * Contrato de qualquer fonte de dados de futebol (ARCHITECTURE.md §6).
 * Desenhado por caso de uso, para aproveitar chamadas em lote.
 */
export interface FootballProvider {
  readonly name: string;

  /** Todas as partidas de uma temporada (resumo, sem eventos). */
  getSeasonFixtures(leagueId: string, season: string): Promise<PlanetMatch[]>;
  /** Times da temporada, com o estádio principal de cada um. */
  getSeasonTeams(leagueId: string, season: string): Promise<PlanetTeam[]>;
  /** Partidas de um dia (UTC) nas ligas monitoradas. */
  getFixturesByDate(dateUtc: string, leagueIds: string[]): Promise<PlanetMatch[]>;
  /** Placar/status das partidas em andamento (chamada leve). */
  getLiveFixtures(leagueIds: string[]): Promise<PlanetMatch[]>;
  /** Pacote completo (eventos, estatísticas, escalações) em lote. */
  getFixtureSnapshots(externalIds: string[]): Promise<SnapshotResult[]>;
}
