/**
 * Faixas de consulta (ARCHITECTURE.md §8). Funções puras: dado o estado de uma
 * partida e a hora atual, em que faixa ela está e quando consultar de novo.
 */
import type { MatchStatus } from '../domain/models';

export type PollTier = 'SCHEDULED' | 'UPCOMING' | 'LIVE' | 'COOLDOWN' | 'DONE';

export interface PollIntervals {
  /** Partidas em andamento. */
  liveMs: number;
  /** Até 2 h antes do início (escalações saem ~1 h antes). */
  upcomingMs: number;
  /** Depois do apito final, para pegar correções. */
  cooldownMs: number;
  /** Calendário distante. */
  scheduledMs: number;
}

export const DEFAULT_INTERVALS: PollIntervals = {
  liveMs: 30_000,
  upcomingMs: 10 * 60_000,
  cooldownMs: 15 * 60_000,
  scheduledMs: 24 * 60 * 60_000,
};

const H = 60 * 60_000;
/** Duração típica de uma partida, para quando o provedor não informa o fim. */
export const TYPICAL_MATCH_MS = 2 * H;

export interface PollInput {
  status: MatchStatus;
  scheduledAtUtc: Date;
  finishedAtUtc: Date | null;
}

export function classifyTier(m: PollInput, now: Date): PollTier {
  const t = now.getTime();
  const start = m.scheduledAtUtc.getTime();
  switch (m.status) {
    case 'LIVE':
    case 'HALFTIME':
    case 'SUSPENDED':
      return 'LIVE';
    case 'POSTPONED':
    case 'CANCELLED':
      return 'DONE';
    case 'FINISHED': {
      const end = m.finishedAtUtc?.getTime() ?? start + TYPICAL_MATCH_MS;
      return t - end < H ? 'COOLDOWN' : 'DONE';
    }
    case 'SCHEDULED':
      // Passou do horário e o provedor ainda não marcou como ao vivo: atraso no início.
      // Consulta como ao vivo por até 3 h; depois desiste (provável adiamento não informado).
      if (t >= start) return t - start < 3 * H ? 'LIVE' : 'DONE';
      return start - t <= 2 * H ? 'UPCOMING' : 'SCHEDULED';
  }
}

/** Próxima consulta. Em erro, espera mais a cada falha seguida (até 5 min). */
export function nextPollAt(
  tier: PollTier,
  now: Date,
  intervals: PollIntervals = DEFAULT_INTERVALS,
  consecutiveErrors = 0,
  scheduledAtUtc?: Date,
): Date {
  const base = {
    LIVE: intervals.liveMs,
    UPCOMING: intervals.upcomingMs,
    COOLDOWN: intervals.cooldownMs,
    SCHEDULED: intervals.scheduledMs,
    DONE: 365 * 24 * H,
  }[tier];

  if (consecutiveErrors > 0 && tier !== 'DONE') {
    return new Date(now.getTime() + Math.min(5 * 60_000, base * 2 ** consecutiveErrors));
  }
  // Partida agendada: acorda a tempo de entrar na faixa UPCOMING, mesmo que o intervalo seja longo.
  if (tier === 'SCHEDULED' && scheduledAtUtc) {
    const enterUpcoming = scheduledAtUtc.getTime() - 2 * H;
    return new Date(
      Math.min(now.getTime() + base, Math.max(now.getTime() + 60_000, enterUpcoming)),
    );
  }
  return new Date(now.getTime() + base);
}
