/**
 * Relógio virtual do replay: converte o tempo real decorrido em
 * "segundos de partida" e decide fase, minuto e quais eventos já aconteceram.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any;

/** Intervalo comprimido (em segundos de partida). */
export const HALFTIME_SECONDS = 4 * 60;

export interface ReplayClock {
  firstHalfEnd: number;
  secondHalfStart: number;
  end: number;
}

/** Acréscimos de cada tempo, deduzidos dos próprios eventos (ex.: gol aos 45+3). */
export function buildClock(events: Raw[]): ReplayClock {
  const extra = (half: 1 | 2) =>
    Math.max(
      1,
      ...events
        .filter((e) => (half === 1 ? e.time.elapsed <= 45 : e.time.elapsed >= 90) && e.time.extra)
        .map((e) => Number(e.time.extra) + 1),
    );
  const firstHalfEnd = (45 + extra(1)) * 60;
  const secondHalfStart = firstHalfEnd + HALFTIME_SECONDS;
  return { firstHalfEnd, secondHalfStart, end: secondHalfStart + (45 + extra(2)) * 60 };
}

/** Momento (em segundos de partida) em que um evento aconteceu. */
export function eventTime(e: { minute: number; extra: number | null }, clock: ReplayClock) {
  const inMinute = 30; // meio do minuto
  if (e.minute <= 45) return (e.minute - 1 + (e.extra ?? 0)) * 60 + inMinute;
  return clock.secondHalfStart + (e.minute - 46 + (e.extra ?? 0)) * 60 + inMinute;
}

export type Phase = 'NS' | '1H' | 'HT' | '2H' | 'FT';

/** Fase e minuto exibido (no formato da API: elapsed + extra) num instante. */
export function phaseAt(
  t: number,
  clock: ReplayClock,
): { phase: Phase; elapsed: number | null; extra: number | null } {
  if (t < 0) return { phase: 'NS', elapsed: null, extra: null };
  if (t < clock.firstHalfEnd) {
    const minute = Math.floor(t / 60) + 1;
    return minute > 45
      ? { phase: '1H', elapsed: 45, extra: minute - 45 }
      : { phase: '1H', elapsed: minute, extra: null };
  }
  if (t < clock.secondHalfStart) return { phase: 'HT', elapsed: 45, extra: null };
  if (t < clock.end) {
    const minute = 45 + Math.floor((t - clock.secondHalfStart) / 60) + 1;
    return minute > 90
      ? { phase: '2H', elapsed: 90, extra: minute - 90 }
      : { phase: '2H', elapsed: minute, extra: null };
  }
  return { phase: 'FT', elapsed: 90, extra: null };
}
