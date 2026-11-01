import type { MatchDayDTO } from '@pf/shared';

/**
 * Datas "do torcedor": o dia é contado no fuso de quem consulta, não em UTC.
 * Um jogo às 21h30 de Brasília (00h30 UTC do dia seguinte) é do dia 22, não do 23.
 * O fuso chega como deslocamento em minutos a leste de UTC (Brasília = -180).
 */
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Início e fim (exclusivo) do dia local `date` (AAAA-MM-DD), em UTC. */
export function localDayRange(date: string, offsetMinutes: number) {
  const [y, m, d] = date.split('-').map(Number);
  const from = new Date(Date.UTC(y, m - 1, d) - offsetMinutes * MINUTE);
  return { from, to: new Date(from.getTime() + DAY) };
}

/** Intervalo de vários dias locais, de `first` até `last` inclusive. */
export function localDaysRange(first: string, last: string, offsetMinutes: number) {
  return {
    from: localDayRange(first, offsetMinutes).from,
    to: localDayRange(last, offsetMinutes).to,
  };
}

/** Dia local (AAAA-MM-DD) de um instante. */
export function localDate(instant: Date, offsetMinutes: number) {
  return new Date(instant.getTime() + offsetMinutes * MINUTE).toISOString().slice(0, 10);
}

/** Quantos dias entre duas datas AAAA-MM-DD (b - a). */
export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
}

type DayCount = MatchDayDTO;

/** Agrupa partidas por dia local, em ordem. */
export function countByLocalDay(
  rows: { scheduledAtUtc: Date; live: boolean }[],
  offsetMinutes: number,
): DayCount[] {
  const map = new Map<string, DayCount>();
  for (const r of rows) {
    const date = localDate(r.scheduledAtUtc, offsetMinutes);
    const day = map.get(date) ?? { date, count: 0, live: 0 };
    day.count++;
    if (r.live) day.live++;
    map.set(date, day);
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}
