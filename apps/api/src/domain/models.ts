/**
 * Modelos internos do Planet Football (ARCHITECTURE.md §6).
 * Todo provedor converte suas respostas para estes tipos; nada fora de
 * integrations/providers conhece o formato de uma API externa.
 */
import type { EVENT_TYPE, MATCH_PERIOD, MATCH_STATUS } from '../db/schema';

export type MatchStatus = (typeof MATCH_STATUS)[number];
export type MatchPeriod = (typeof MATCH_PERIOD)[number];
export type EventType = (typeof EVENT_TYPE)[number];

export interface PlanetRef {
  externalId: string;
  name: string;
}

export interface PlanetTeam extends PlanetRef {
  code: string | null;
  logoUrl: string | null;
  countryName: string | null;
  /** Estádio principal informado pelo provedor. */
  venue: PlanetVenue | null;
}

export interface PlanetVenue extends PlanetRef {
  /** Texto cru do provedor, ex.: "Rio de Janeiro, Rio de Janeiro". */
  city: string | null;
  capacity: number | null;
}

export interface PlanetCompetition extends PlanetRef {
  countryName: string | null;
  logoUrl: string | null;
  type: 'LEAGUE' | 'CUP' | 'INTERNATIONAL';
}

export interface PlanetMatch {
  externalId: string;
  competition: PlanetCompetition;
  season: string;
  round: string | null;
  home: PlanetTeam;
  away: PlanetTeam;
  venue: PlanetVenue | null;
  status: MatchStatus;
  /** Código de status cru, guardado para log quando não reconhecido. */
  providerStatus: string;
  currentPeriod: MatchPeriod | null;
  minute: number | null;
  extraMinute: number | null;
  homeScore: number | null;
  awayScore: number | null;
  homePenalties: number | null;
  awayPenalties: number | null;
  scheduledAtUtc: Date;
  startedAtUtc: Date | null;
}

export interface PlanetEvent {
  externalId: string | null;
  type: EventType;
  detail: string | null;
  /** Time a favor do evento (no gol contra, o time beneficiado). */
  teamExternalId: string | null;
  player: PlanetRef | null;
  /** Assistência; na substituição, quem ENTRA (player = quem sai). */
  assist: PlanetRef | null;
  minute: number;
  extraMinute: number | null;
}

export interface PlanetStatistic {
  teamExternalId: string;
  period: 'ALL' | '1H' | '2H' | 'ET';
  statType: string;
  valueNumeric: number | null;
  valueText: string | null;
}

export interface PlanetLineupPlayer {
  player: PlanetRef;
  number: number | null;
  position: 'GK' | 'DF' | 'MF' | 'FW' | null;
  grid: string | null;
  isStarter: boolean;
}

export interface PlanetLineup {
  teamExternalId: string;
  formation: string | null;
  coachName: string | null;
  kitPrimaryColor: string | null;
  kitNumberColor: string | null;
  players: PlanetLineupPlayer[];
}

/** Pacote completo de uma partida num instante (ARCHITECTURE.md §6). */
export interface MatchSnapshot {
  match: PlanetMatch;
  events: PlanetEvent[];
  statistics: PlanetStatistic[];
  lineups: PlanetLineup[];
  capturedAtUtc: Date;
}
