/**
 * Provedor de replay (ARCHITECTURE.md §12): reapresenta uma partida gravada
 * como se estivesse ao vivo, gerando respostas no formato da API-Football.
 * Elas passam pelo MESMO normalizador e pela mesma ingestão dos dados reais.
 */
import type { PlanetMatch, PlanetTeam } from '../../../domain/models';
import { normalizeFixture, normalizeSnapshot } from '../api-football/normalizer';
import type { FootballProvider, SnapshotResult } from '../types';
import { buildClock, eventTime, phaseAt, type ReplayClock } from './timeline';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any;

export interface ReplayOptions {
  /** Detalhe completo da partida gravada (item de /fixtures?id=). */
  recording: Raw;
  /** Quantas vezes mais rápido que o tempo real. */
  speed: number;
  /** Insere um gol que o "VAR" anula logo depois, para demonstrar a reconciliação. */
  varDemo?: boolean;
  /** Relógio injetável (testes). */
  now?: () => number;
}

export const REPLAY_PREFIX = 'replay-';

const isScoringGoal = (e: Raw) => e.type === 'Goal' && !/missed/i.test(e.detail ?? '');

export class ReplayProvider implements FootballProvider {
  readonly name = 'replay';
  readonly externalId: string;
  readonly clock: ReplayClock;
  private readonly startedAt: number;
  private readonly now: () => number;
  private readonly fakeGoal: { event: Raw; from: number; to: number } | null;

  constructor(private readonly opts: ReplayOptions) {
    this.now = opts.now ?? Date.now;
    this.startedAt = this.now();
    this.externalId = `${REPLAY_PREFIX}${opts.recording.fixture.id}`;
    this.clock = buildClock(opts.recording.events ?? []);
    this.fakeGoal = opts.varDemo ? this.buildFakeGoal() : null;
  }

  /** Gol do visitante aos 52' que some aos 55' (o VAR anulou). */
  private buildFakeGoal() {
    const lineup = this.opts.recording.lineups?.find(
      (l: Raw) => l.team.id === this.opts.recording.teams.away.id,
    );
    const striker = lineup?.startXI?.at(-1)?.player ?? { id: null, name: 'Atacante' };
    const event = {
      time: { elapsed: 52, extra: null },
      team: this.opts.recording.teams.away,
      player: { id: striker.id, name: striker.name },
      assist: { id: null, name: null },
      type: 'Goal',
      detail: 'Normal Goal',
      comments: null,
    };
    const from = eventTime({ minute: 52, extra: null }, this.clock);
    return { event, from, to: from + 3 * 60 };
  }

  /** Segundos de partida decorridos. */
  matchSeconds() {
    return ((this.now() - this.startedAt) / 1000) * this.opts.speed;
  }

  get finished() {
    return this.matchSeconds() >= this.clock.end;
  }

  /** Resposta da "API" neste instante. */
  rawAt(t = this.matchSeconds()): Raw {
    const rec = this.opts.recording;
    const { phase, elapsed, extra } = phaseAt(t, this.clock);
    const happened = (e: Raw) =>
      eventTime({ minute: e.time.elapsed, extra: e.time.extra }, this.clock) <= t;

    const events: Raw[] = (rec.events ?? []).filter(happened);
    if (this.fakeGoal && t >= this.fakeGoal.from && t < this.fakeGoal.to) {
      events.push(this.fakeGoal.event);
      events.sort(
        (a, b) => a.time.elapsed - b.time.elapsed || (a.time.extra ?? 0) - (b.time.extra ?? 0),
      );
    }

    // Placar = gols já acontecidos (a "API" mantém placar e eventos coerentes).
    const goals = { home: 0, away: 0 };
    for (const e of events.filter(isScoringGoal)) {
      if (e.team.id === rec.teams.home.id) goals.home++;
      else goals.away++;
    }

    // Estatísticas de contagem crescem ao longo do jogo; porcentagens ficam fixas.
    const progress = Math.min(1, Math.max(0, t / this.clock.end));
    const statistics = (rec.statistics ?? []).map((team: Raw) => ({
      ...team,
      statistics: team.statistics.map((s: Raw) => ({
        ...s,
        value:
          typeof s.value === 'number'
            ? Math.round(s.value * progress)
            : typeof s.value === 'string' && !s.value.includes('%')
              ? (Number(s.value) * progress).toFixed(2)
              : s.value,
      })),
    }));

    const long = {
      NS: 'Not Started',
      '1H': 'First Half',
      HT: 'Halftime',
      '2H': 'Second Half',
      FT: 'Match Finished',
    }[phase];
    return {
      ...rec,
      fixture: {
        ...rec.fixture,
        id: this.externalId,
        date: new Date(this.startedAt).toISOString(),
        periods: { first: Math.floor(this.startedAt / 1000), second: null },
        status: { long, short: phase, elapsed, extra },
      },
      league: { ...rec.league, round: 'Replay' },
      goals: phase === 'NS' ? { home: null, away: null } : goals,
      events,
      statistics: phase === 'NS' ? [] : statistics,
    };
  }

  // ---------- FootballProvider ----------

  async getLiveFixtures(): Promise<PlanetMatch[]> {
    return [normalizeFixture(this.rawAt())];
  }

  async getFixtureSnapshots(ids: string[]): Promise<SnapshotResult[]> {
    return ids.map((id) =>
      id === this.externalId
        ? { ok: true as const, snapshot: normalizeSnapshot(this.rawAt()) }
        : { ok: false as const, externalId: id, reason: 'fora do replay' },
    );
  }

  async getSeasonFixtures(): Promise<PlanetMatch[]> {
    return [];
  }
  async getSeasonTeams(): Promise<PlanetTeam[]> {
    return [];
  }
  async getFixturesByDate(): Promise<PlanetMatch[]> {
    return [];
  }
}
