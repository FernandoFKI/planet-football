/**
 * Laço ao vivo (ARCHITECTURE.md §8–§11): consulta o provedor, grava pela
 * ingestão, compara com o estado anterior e avisa os clientes.
 * Não sabe de onde vêm os dados: replay hoje, API-Football na Fase 13.
 */
import { createHash } from 'node:crypto';
import { LIVE_ROOM, matchRoom, type ClubSummaryDTO } from '@pf/shared';
import type { Db } from '../db/client';
import type { MatchSnapshot } from '../domain/models';
import type { FootballProvider } from '../integrations/providers/types';
import { IngestionWriter } from '../ingestion/writer';
import { findMatch } from '../repositories/match.repository';
import type { LiveEmitter } from '../realtime/socket';

interface LastState {
  homeScore: number;
  awayScore: number;
  status: string;
  minute: number | null;
  extraMinute: number | null;
  statsHash: string;
  lineupsHash: string;
}

const GOAL_TYPES = new Set(['GOAL', 'OWN_GOAL', 'PENALTY_GOAL']);
const hash = (v: unknown) => createHash('sha1').update(JSON.stringify(v)).digest('hex');

export class LiveService {
  private provider: FootballProvider | null = null;
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private last = new Map<number, LastState>();
  private clubs = new Map<number, { home: ClubSummaryDTO; away: ClubSummaryDTO }>();
  /** Chamado quando o provedor termina (ex.: replay chegou ao apito final). */
  onIdle: (() => void) | null = null;

  constructor(
    private readonly db: Db,
    private readonly emit: LiveEmitter,
    /** Provedor usado para gravar clubes e estádios (o replay reaproveita os da API). */
    private readonly writerProvider = 'api-football',
    private readonly intervalMs = 2000,
  ) {}

  setProvider(provider: FootballProvider | null) {
    this.provider = provider;
    this.last.clear();
    this.clubs.clear();
    if (provider && !this.timer) {
      this.timer = setInterval(() => void this.tick(), this.intervalMs);
    }
    if (!provider && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  get active() {
    return this.provider;
  }

  /** Uma rodada de consulta. Erros são registrados e não derrubam o laço. */
  async tick(): Promise<number[]> {
    if (!this.provider || this.running) return [];
    this.running = true;
    try {
      const live = await this.provider.getLiveFixtures([]);
      if (!live.length) return [];
      const results = await this.provider.getFixtureSnapshots(live.map((m) => m.externalId));
      const ids: number[] = [];
      for (const r of results) {
        if (!r.ok) continue;
        ids.push(await this.processSnapshot(r.snapshot));
      }
      if (live.every((m) => m.status === 'FINISHED')) {
        this.setProvider(null);
        this.onIdle?.();
      }
      return ids;
    } catch (e) {
      console.error('[live] falha na rodada:', e instanceof Error ? e.message : e);
      return [];
    } finally {
      this.running = false;
    }
  }

  /**
   * Grava um snapshot e avisa os clientes do que mudou.
   * Usado pelo laço do replay e pelo agendador do provedor real.
   */
  async processSnapshot(snap: MatchSnapshot) {
    const writer = new IngestionWriter(this.db, this.writerProvider);
    const res = await writer.snapshot(snap);
    const id = res.matchId;
    const m = snap.match;
    const rooms = [LIVE_ROOM, matchRoom(id)];

    if (!this.clubs.has(id)) {
      const dto = await findMatch(this.db, id);
      if (dto) this.clubs.set(id, { home: dto.home, away: dto.away });
    }
    const clubs = this.clubs.get(id)!;
    const now: LastState = {
      homeScore: m.homeScore ?? 0,
      awayScore: m.awayScore ?? 0,
      status: m.status,
      minute: m.minute,
      extraMinute: m.extraMinute,
      statsHash: hash(snap.statistics),
      lineupsHash: hash(snap.lineups),
    };
    const prev = this.last.get(id);
    this.last.set(id, now);

    // Placar é a verdade: a animação depende da mudança do placar, não do evento (§10).
    if (prev) {
      for (const side of ['home', 'away'] as const) {
        const before = side === 'home' ? prev.homeScore : prev.awayScore;
        const after = side === 'home' ? now.homeScore : now.awayScore;
        if (after === before) continue;
        const teamExt = side === 'home' ? m.home.externalId : m.away.externalId;
        const scorer =
          after > before
            ? ([...snap.events]
                .reverse()
                .find((e) => GOAL_TYPES.has(e.type) && e.teamExternalId === teamExt)?.player
                ?.name ?? null)
            : null;
        this.emit(rooms, 'score:update', {
          matchId: id,
          homeScore: now.homeScore,
          awayScore: now.awayScore,
          direction: after > before ? 'up' : 'down',
          side,
          status: m.status,
          minute: m.minute,
          extraMinute: m.extraMinute,
          scorer,
          ...clubs,
        });
      }
    }

    if (
      !prev ||
      prev.status !== now.status ||
      prev.minute !== now.minute ||
      prev.extraMinute !== now.extraMinute
    ) {
      this.emit(rooms, 'status:update', {
        matchId: id,
        status: m.status,
        minute: m.minute,
        extraMinute: m.extraMinute,
      });
    }
    if (res.inserted || res.corrected || res.cancelled.length) {
      this.emit([matchRoom(id)], 'events:update', { matchId: id });
    }
    if (res.cancelled.length) {
      this.emit([matchRoom(id)], 'event:cancelled', { matchId: id, eventIds: res.cancelled });
    }
    if (prev && prev.statsHash !== now.statsHash)
      this.emit([matchRoom(id)], 'stats:update', { matchId: id });
    if (prev && prev.lineupsHash !== now.lineupsHash) {
      this.emit([matchRoom(id)], 'lineups:update', { matchId: id });
    }
    return id;
  }
}
