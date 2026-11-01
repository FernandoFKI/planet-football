/** Mensagens em tempo real (ARCHITECTURE.md §11). */
import type { ClubSummaryDTO, MatchStatus } from './dto';

export const LIVE_ROOM = 'live';
export const matchRoom = (id: number) => `match:${id}`;

export interface ScoreUpdate {
  matchId: number;
  homeScore: number;
  awayScore: number;
  /** up = gol; down = gol anulado. */
  direction: 'up' | 'down';
  side: 'home' | 'away';
  status: MatchStatus;
  minute: number | null;
  extraMinute: number | null;
  /** Autor, quando o evento do gol já chegou. */
  scorer: string | null;
  home: ClubSummaryDTO;
  away: ClubSummaryDTO;
}

export interface StatusUpdate {
  matchId: number;
  status: MatchStatus;
  minute: number | null;
  extraMinute: number | null;
}

/** Algo mudou; o cliente busca de novo pela API REST. */
export interface MatchSignal {
  matchId: number;
}

export interface EventCancelled {
  matchId: number;
  eventIds: number[];
}

export interface ServerToClientEvents {
  'score:update': (p: ScoreUpdate) => void;
  'status:update': (p: StatusUpdate) => void;
  'events:update': (p: MatchSignal) => void;
  'event:cancelled': (p: EventCancelled) => void;
  'stats:update': (p: MatchSignal) => void;
  'lineups:update': (p: MatchSignal) => void;
}

export interface ClientToServerEvents {
  join: (room: string) => void;
  leave: (room: string) => void;
}

export interface ReplayRecordingDTO {
  id: string;
  label: string;
  date: string;
}

export interface ReplayStatusDTO {
  available: boolean;
  /** false = replay automático; visitantes não podem iniciar/parar. */
  controls: boolean;
  running: { matchId: number; speed: number; varDemo: boolean; finished: boolean } | null;
  recordings: ReplayRecordingDTO[];
}

export interface LiveStatusDTO {
  /** Agendador de jogos reais (null = desligado). */
  scheduler: {
    provider: string;
    calendarDay: string | null;
    tiers: Record<string, number>;
    calendarRefreshes: number;
    snapshotCalls: number;
    errors: number;
  } | null;
  replay: { enabled: boolean; autoplay: boolean };
}
