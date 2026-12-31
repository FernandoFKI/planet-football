import type { MatchStatus } from '@pf/shared';

const STATUS_LABEL: Record<MatchStatus, string> = {
  SCHEDULED: 'Agendado',
  LIVE: 'Ao vivo',
  HALFTIME: 'Intervalo',
  FINISHED: 'Encerrado',
  POSTPONED: 'Adiado',
  CANCELLED: 'Cancelado',
  SUSPENDED: 'Suspenso',
};

export const statusLabel = (s: MatchStatus) => STATUS_LABEL[s];
export const isLive = (s: MatchStatus) => s === 'LIVE' || s === 'HALFTIME';

/** Minuto no formato do futebol: 45+3'. */
export function formatMinute(minute: number | null, extra: number | null) {
  if (minute === null) return '';
  return extra ? `${minute}+${extra}'` : `${minute}'`;
}

/** Data e hora no fuso do usuário (o backend sempre manda UTC). */
export function formatKickoff(isoUtc: string, timeZone?: string) {
  const d = new Date(isoUtc);
  const raw = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone,
  }).format(d);
  // "sáb., 22 de jun. de 2024" → "Sáb., 22 de jun. de 2024"
  const date = raw.charAt(0).toUpperCase() + raw.slice(1);
  const time = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(d);
  return { date, time };
}

/**
 * Horário do jogo no fuso do estádio, só quando difere do de quem vê:
 * "16:00 em Londres" (com o dia da semana se cair em outro dia). Null no mesmo horário.
 */
export function localKickoff(
  isoUtc: string,
  timeZone: string | null | undefined,
  place: string | null | undefined,
  viewerZone?: string,
) {
  if (!timeZone || !place) return null;
  const d = new Date(isoUtc);
  const fmt = (zone: string | undefined, withDay: boolean) =>
    new Intl.DateTimeFormat('pt-BR', {
      ...(withDay ? { weekday: 'short' as const } : {}),
      hour: '2-digit',
      minute: '2-digit',
      timeZone: zone,
    }).format(d);
  try {
    if (fmt(timeZone, true) === fmt(viewerZone, true)) return null;
    const sameDay =
      d.toLocaleDateString('en-CA', { timeZone }) ===
      d.toLocaleDateString('en-CA', { timeZone: viewerZone });
    // "sáb., 16:00" → "sáb., 16:00"; no mesmo dia, só a hora
    return `${fmt(timeZone, !sameDay)} em ${place}`;
  } catch {
    return null; // fuso desconhecido para o navegador
  }
}

export const formatCapacity = (n: number | null) =>
  n === null ? null : `${new Intl.NumberFormat('pt-BR').format(n)} lugares`;

/** Iniciais para o escudo reserva quando não há logo. */
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter((w) => w.length > 2 || /^[A-Z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

/** 22.9068, -43.1729 → "22°54′ S, 43°10′ O" (como legenda de atlas). */
export function formatCoords(lat: number, lng: number) {
  const part = (v: number, pos: string, neg: string) => {
    const a = Math.abs(v);
    const deg = Math.floor(a);
    const min = Math.round((a - deg) * 60);
    const [d, m] = min === 60 ? [deg + 1, 0] : [deg, min];
    return `${d}°${String(m).padStart(2, '0')}′ ${v >= 0 ? pos : neg}`;
  };
  return `${part(lat, 'N', 'S')}, ${part(lng, 'L', 'O')}`;
}

/** Cidade e estado sem repetir o nome: "Rio de Janeiro, Rio de Janeiro" → "Rio de Janeiro". */
export function placeLabel(city?: string | null, region?: string | null) {
  if (city && region && city === region) return city;
  return [city, region].filter(Boolean).join(', ');
}

// ---------- datas da agenda (dia local do navegador, AAAA-MM-DD) ----------

const pad = (n: number) => String(n).padStart(2, '0');

/** Data local de hoje no formato AAAA-MM-DD. */
export function todayLocal(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Deslocamento do fuso do navegador nesse dia, em minutos a leste de UTC (Brasília = -180). */
export const tzOffsetFor = (date: string) => -new Date(`${date}T12:00:00`).getTimezoneOffset();

/** Soma dias a uma data AAAA-MM-DD. */
export function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + n);
  return todayLocal(d);
}

/** Primeiro e último dia do mês da data. */
export function monthBounds(date: string) {
  const [y, m] = date.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return { first: `${y}-${pad(m)}-01`, last: `${y}-${pad(m)}-${pad(last)}` };
}

/** Mesmo dia no mês anterior/seguinte (dia 31 vira o último dia do mês, se preciso). */
export function addMonths(date: string, n: number) {
  const [y, m, d] = date.split('-').map(Number);
  const target = new Date(y, m - 1 + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(Math.min(d, last))}`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "2024-06-22" → "Sábado, 22 de junho de 2024". */
export const formatDayTitle = (date: string) =>
  cap(
    new Intl.DateTimeFormat('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(`${date}T12:00:00`)),
  );

/** "2024-06-22" → "Junho de 2024". */
export const formatMonthTitle = (date: string) =>
  cap(
    new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
      new Date(`${date}T12:00:00`),
    ),
  );

/** Semanas do mês para o calendário, começando no domingo (null = fora do mês). */
export function monthGrid(date: string): (string | null)[][] {
  const { first, last } = monthBounds(date);
  const startWeekday = new Date(`${first}T12:00:00`).getDay();
  const total = Number(last.slice(8));
  const cells: (string | null)[] = Array(startWeekday).fill(null);
  for (let d = 1; d <= total; d++) cells.push(`${first.slice(0, 8)}${pad(d)}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

let regionNames: Intl.DisplayNames | null | undefined;

/**
 * Nome do país em português pelo código ISO ("GB" → "Reino Unido"), sem baixar
 * o mapa: o modo leve usa isto no lugar do topojson. Código desconhecido = null.
 */
export function countryName(iso2: string): string | null {
  if (regionNames === undefined) {
    try {
      regionNames = new Intl.DisplayNames(['pt-BR'], { type: 'region' });
    } catch {
      regionNames = null;
    }
  }
  const code = iso2.toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  try {
    const name = regionNames?.of(code);
    return name && name !== code ? name : null;
  } catch {
    return null;
  }
}
