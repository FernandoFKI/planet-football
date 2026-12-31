/**
 * Converte respostas da API-Football (v3) para os modelos internos.
 * Regras levantadas na Fase 0 — ARCHITECTURE.md §7.1. Funções puras.
 */
import { roundLabel } from '../../../domain/rounds';
import type {
  EventType,
  MatchPeriod,
  MatchSnapshot,
  MatchStatus,
  PlanetCompetition,
  PlanetEvent,
  PlanetLineup,
  PlanetMatch,
  PlanetStatistic,
  PlanetTeam,
  PlanetVenue,
} from '../../../domain/models';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any;

const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const int = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));

// ---------- status ----------

const STATUS: Record<string, { status: MatchStatus; period?: MatchPeriod }> = {
  TBD: { status: 'SCHEDULED' },
  NS: { status: 'SCHEDULED' },
  '1H': { status: 'LIVE', period: '1H' },
  HT: { status: 'HALFTIME', period: 'HT' },
  '2H': { status: 'LIVE', period: '2H' },
  ET: { status: 'LIVE', period: 'ET' },
  BT: { status: 'LIVE', period: 'ET' },
  P: { status: 'LIVE', period: 'PEN' },
  LIVE: { status: 'LIVE' },
  INT: { status: 'SUSPENDED' },
  SUSP: { status: 'SUSPENDED' },
  FT: { status: 'FINISHED' },
  AET: { status: 'FINISHED' },
  PEN: { status: 'FINISHED' },
  PST: { status: 'POSTPONED' },
  CANC: { status: 'CANCELLED' },
  ABD: { status: 'CANCELLED' },
  // W.O. e vitória decretada valem como jogo encerrado, com o placar que o provedor manda
  AWD: { status: 'FINISHED' },
  WO: { status: 'FINISHED' },
};

/** null = código desconhecido (quem chama mantém o status anterior e registra em log). */
export function mapStatus(
  short: string,
): { status: MatchStatus; period: MatchPeriod | null } | null {
  const hit = STATUS[short];
  return hit ? { status: hit.status, period: hit.period ?? null } : null;
}

// ---------- referência ----------

export function normalizeVenue(raw: Raw): PlanetVenue | null {
  if (!raw?.id && !raw?.name) return null;
  return {
    externalId: str(raw.id) ?? `name:${raw.name}`,
    name: raw.name,
    city: raw.city ?? null,
    capacity: int(raw.capacity),
  };
}

export function normalizeTeam(raw: Raw, venue: Raw = null): PlanetTeam {
  return {
    externalId: String(raw.id),
    name: raw.name,
    code: raw.code ?? null,
    logoUrl: raw.logo ?? null,
    countryName: raw.country ?? null,
    venue: venue ? normalizeVenue(venue) : null,
  };
}

/** Item de GET /teams?league=&season= */
export const normalizeTeamEntry = (entry: Raw): PlanetTeam =>
  normalizeTeam(entry.team, entry.venue);

export function normalizeCompetition(league: Raw): PlanetCompetition {
  return {
    externalId: String(league.id),
    name: league.name,
    countryName: league.country ?? null,
    logoUrl: league.logo ?? null,
    type:
      league.country === 'World'
        ? 'INTERNATIONAL'
        : /cup|copa/i.test(league.name)
          ? 'CUP'
          : 'LEAGUE',
  };
}

// ---------- partida ----------

/** Item de GET /fixtures (lista ou detalhe). */
export function normalizeFixture(raw: Raw): PlanetMatch {
  const short = raw.fixture.status.short as string;
  const mapped = mapStatus(short);
  const round = typeof raw.league.round === 'string' ? raw.league.round : null;

  return {
    externalId: String(raw.fixture.id),
    competition: normalizeCompetition(raw.league),
    season: String(raw.league.season),
    round: roundLabel(round),
    home: normalizeTeam(raw.teams.home),
    away: normalizeTeam(raw.teams.away),
    venue: normalizeVenue(raw.fixture.venue),
    status: mapped?.status ?? 'SCHEDULED',
    providerStatus: short,
    currentPeriod: mapped?.period ?? null,
    minute: int(raw.fixture.status.elapsed),
    extraMinute: int(raw.fixture.status.extra),
    homeScore: int(raw.goals.home),
    awayScore: int(raw.goals.away),
    homePenalties: int(raw.score?.penalty?.home),
    awayPenalties: int(raw.score?.penalty?.away),
    scheduledAtUtc: new Date(raw.fixture.date),
    startedAtUtc: raw.fixture.periods?.first ? new Date(raw.fixture.periods.first * 1000) : null,
  };
}

// ---------- eventos ----------

export function mapEventType(type: string, detail: string | null): EventType | null {
  const t = type.toLowerCase();
  const d = (detail ?? '').toLowerCase();
  if (t === 'goal') {
    if (d.includes('own')) return 'OWN_GOAL';
    if (d.includes('missed')) return 'MISSED_PENALTY';
    if (d.includes('penalty')) return 'PENALTY_GOAL';
    return 'GOAL';
  }
  if (t === 'card') {
    if (d.includes('second')) return 'SECOND_YELLOW';
    if (d.includes('red')) return 'RED';
    if (d.includes('yellow')) return 'YELLOW';
    return null;
  }
  if (t === 'subst') return 'SUBSTITUTION';
  if (t === 'var') return 'VAR';
  return null;
}

const ref = (r: Raw) =>
  r?.id || r?.name ? { externalId: str(r.id) ?? `name:${r.name}`, name: r.name } : null;

export function normalizeEvents(raw: Raw[], warn: (msg: string) => void = () => {}): PlanetEvent[] {
  const out: PlanetEvent[] = [];
  for (const e of raw ?? []) {
    const type = mapEventType(e.type, e.detail);
    if (!type) {
      warn(`evento desconhecido: ${e.type} / ${e.detail}`);
      continue;
    }
    out.push({
      externalId: str(e.id) /* a API-Football não manda id hoje (Fase 0) */,
      type,
      detail: e.comments ? `${e.detail} (${e.comments})` : (e.detail ?? null),
      teamExternalId: str(e.team?.id),
      player: ref(e.player),
      assist: ref(e.assist),
      minute: int(e.time.elapsed) ?? 0,
      extraMinute: int(e.time.extra),
    });
  }
  return out;
}

// ---------- estatísticas ----------

/** Catálogo de DATABASE.md §4. Estatísticas fora dele são ignoradas. */
const STAT_TYPES: Record<string, string> = {
  'Shots on Goal': 'shots_on_target',
  'Shots off Goal': 'shots_off_target',
  'Total Shots': 'shots',
  'Blocked Shots': 'shots_blocked',
  'Shots insidebox': 'shots_inside_box',
  'Shots outsidebox': 'shots_outside_box',
  Fouls: 'fouls',
  'Corner Kicks': 'corners',
  Offsides: 'offsides',
  'Ball Possession': 'possession',
  'Yellow Cards': 'yellow_cards',
  'Red Cards': 'red_cards',
  'Goalkeeper Saves': 'saves',
  'Total passes': 'passes',
  'Passes accurate': 'passes_accurate',
  'Passes %': 'pass_accuracy',
  expected_goals: 'xg',
};

/** 7 → 7; "41%" → 41; "1.28" → 1.28; null → null (desconhecido, não zero). */
export function parseStatValue(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace('%', '').trim());
  return Number.isFinite(n) ? n : null;
}

export function normalizeStatistics(raw: Raw[]): PlanetStatistic[] {
  const out: PlanetStatistic[] = [];
  for (const team of raw ?? []) {
    for (const s of team.statistics ?? []) {
      const statType = STAT_TYPES[s.type];
      if (!statType) continue;
      out.push({
        teamExternalId: String(team.team.id),
        period: 'ALL',
        statType,
        valueNumeric: parseStatValue(s.value),
        valueText: null,
      });
    }
  }
  return out;
}

// ---------- escalações ----------

const POSITION = { G: 'GK', D: 'DF', M: 'MF', F: 'FW' } as const;
const hex = (v: unknown) =>
  typeof v === 'string' && /^[0-9a-f]{6}$/i.test(v) ? `#${v.toUpperCase()}` : null;

export function normalizeLineups(raw: Raw[]): PlanetLineup[] {
  return (raw ?? []).map((l: Raw) => {
    const toPlayer = (p: Raw, isStarter: boolean) => ({
      player: { externalId: String(p.player.id), name: p.player.name },
      number: int(p.player.number),
      position: POSITION[p.player.pos as keyof typeof POSITION] ?? null,
      grid: p.player.grid ?? null,
      isStarter,
    });
    return {
      teamExternalId: String(l.team.id),
      formation: l.formation ?? null,
      coachName: l.coach?.name ?? null,
      kitPrimaryColor: hex(l.team.colors?.player?.primary),
      kitNumberColor: hex(l.team.colors?.player?.number),
      players: [
        ...(l.startXI ?? []).filter((p: Raw) => p.player?.id).map((p: Raw) => toPlayer(p, true)),
        ...(l.substitutes ?? [])
          .filter((p: Raw) => p.player?.id)
          .map((p: Raw) => toPlayer(p, false)),
      ],
    };
  });
}

/** Detalhe completo de uma partida (GET /fixtures?id= ou ?ids=). */
export function normalizeSnapshot(
  raw: Raw,
  capturedAtUtc = new Date(),
  warn?: (m: string) => void,
): MatchSnapshot {
  return {
    match: normalizeFixture(raw),
    events: normalizeEvents(raw.events, warn),
    statistics: normalizeStatistics(raw.statistics),
    lineups: normalizeLineups(raw.lineups),
    capturedAtUtc,
  };
}
