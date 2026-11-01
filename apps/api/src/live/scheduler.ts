/**
 * Agendador do provedor real (ARCHITECTURE.md §8). Mantém o calendário das
 * competições monitoradas e consulta cada partida conforme a sua faixa:
 * 30 s ao vivo, 10 min perto do início, 15 min depois do fim, nada quando encerrada.
 */
import { createHash } from 'node:crypto';
import { and, eq, lte, ne, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import * as t from '../db/schema';
import type { FootballProvider } from '../integrations/providers/types';
import { IngestionWriter } from '../ingestion/writer';
import type { LiveService } from './liveService';
import { classifyTier, DEFAULT_INTERVALS, nextPollAt, type PollIntervals } from './pollPolicy';

export interface SchedulerOptions {
  intervals?: PollIntervals;
  /** Frequência da verificação de "quem está na hora de consultar". */
  tickMs?: number;
  /** Dias à frente no calendário (hoje + N). */
  calendarDays?: number;
  now?: () => Date;
  log?: (msg: string) => void;
}

const dayUtc = (d: Date) => d.toISOString().slice(0, 10);
const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');

export class LiveScheduler {
  private timer: NodeJS.Timeout | null = null;
  private busy = false;
  private calendarDay: string | null = null;
  private readonly intervals: PollIntervals;
  private readonly now: () => Date;
  private readonly log: (msg: string) => void;
  readonly stats = { calendarRefreshes: 0, snapshotCalls: 0, errors: 0 };

  constructor(
    private readonly db: Db,
    private readonly provider: FootballProvider,
    private readonly live: LiveService,
    private readonly opts: SchedulerOptions = {},
  ) {
    this.intervals = opts.intervals ?? DEFAULT_INTERVALS;
    this.now = opts.now ?? (() => new Date());
    this.log = opts.log ?? ((m) => console.log(`[agenda] ${m}`));
  }

  start() {
    if (this.timer) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), this.opts.tickMs ?? 15_000);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Ligas monitoradas deste provedor (ids externos). */
  private async leagues() {
    const rows = await this.db
      .select({ externalId: t.competitions.externalId })
      .from(t.competitions)
      .where(
        and(eq(t.competitions.provider, this.provider.name), eq(t.competitions.isMonitored, true)),
      );
    return rows.map((r) => r.externalId);
  }

  /** Uma volta: atualiza o calendário (1×/dia) e consulta as partidas na hora. */
  async tick() {
    if (this.busy) return;
    this.busy = true;
    try {
      const now = this.now();
      if (this.calendarDay !== dayUtc(now)) await this.refreshCalendar(now);
      await this.pollDue(now);
    } catch (e) {
      this.stats.errors++;
      this.log(`falha: ${e instanceof Error ? e.message : e}`);
    } finally {
      this.busy = false;
    }
  }

  async refreshCalendar(now: Date) {
    const leagues = await this.leagues();
    if (!leagues.length) {
      this.log('nenhuma competição monitorada (rode import:season antes)');
      this.calendarDay = dayUtc(now);
      return;
    }
    const writer = new IngestionWriter(this.db, this.provider.name);
    const days = this.opts.calendarDays ?? 1;
    let total = 0;
    for (let i = 0; i <= days; i++) {
      const date = dayUtc(new Date(now.getTime() + i * 86_400_000));
      const fixtures = await this.provider.getFixturesByDate(date, leagues);
      if (!fixtures.length) continue;
      const ids = await writer.matches(fixtures);
      total += fixtures.length;
      // garante uma linha em sync_state para cada partida do calendário
      const rows = fixtures.map((f) => {
        const tier = classifyTier(
          { status: f.status, scheduledAtUtc: f.scheduledAtUtc, finishedAtUtc: null },
          now,
        );
        return {
          matchId: ids.get(f.externalId)!,
          pollTier: tier,
          nextPollAt: nextPollAt(tier, now, this.intervals, 0, f.scheduledAtUtc),
        };
      });
      await this.db
        .insert(t.syncState)
        .values(rows)
        .onDuplicateKeyUpdate({
          set: {
            pollTier: sql.raw('VALUES(`poll_tier`)'),
            // não adia uma consulta que já estava marcada para antes
            nextPollAt: sql.raw('LEAST(`next_poll_at`, VALUES(`next_poll_at`))'),
          },
        });
    }
    this.calendarDay = dayUtc(now);
    this.stats.calendarRefreshes++;
    this.log(`calendário atualizado: ${total} partida(s) entre hoje e +${days} dia(s)`);
  }

  async pollDue(now: Date) {
    const due = await this.db
      .select({
        matchId: t.syncState.matchId,
        consecutiveErrors: t.syncState.consecutiveErrors,
        lastSnapshotHash: t.syncState.lastSnapshotHash,
        externalId: t.matches.externalId,
      })
      .from(t.syncState)
      .innerJoin(t.matches, eq(t.matches.id, t.syncState.matchId))
      .where(
        and(
          ne(t.syncState.pollTier, 'DONE'),
          lte(t.syncState.nextPollAt, now),
          eq(t.matches.provider, this.provider.name),
        ),
      );
    if (!due.length) return;

    this.stats.snapshotCalls++;
    let results;
    try {
      results = await this.provider.getFixtureSnapshots(due.map((d) => d.externalId));
    } catch (e) {
      await this.markErrors(due, now, e instanceof Error ? e.message : String(e));
      throw e;
    }

    const byExternal = new Map(due.map((d) => [d.externalId, d]));
    for (const r of results) {
      const row = byExternal.get(r.ok ? r.snapshot.match.externalId : r.externalId);
      if (!row) continue;
      if (!r.ok) {
        await this.markErrors([row], now, r.reason);
        continue;
      }
      const snap = r.snapshot;
      const h = hash({ m: snap.match, e: snap.events, s: snap.statistics, l: snap.lineups });
      // snapshot idêntico ao anterior: não reprocessa (economiza escrita no banco)
      if (h !== row.lastSnapshotHash) await this.live.processSnapshot(snap);

      const finishedAtUtc =
        snap.match.status === 'FINISHED' ? await this.finishedAt(row.matchId, now) : null;
      const tier = classifyTier(
        { status: snap.match.status, scheduledAtUtc: snap.match.scheduledAtUtc, finishedAtUtc },
        now,
      );
      await this.db
        .update(t.syncState)
        .set({
          pollTier: tier,
          nextPollAt: nextPollAt(tier, now, this.intervals, 0, snap.match.scheduledAtUtc),
          lastSuccessAt: now,
          lastSnapshotHash: h,
          consecutiveErrors: 0,
          lastError: null,
        })
        .where(eq(t.syncState.matchId, row.matchId));
    }
  }

  /** Registra o horário de fim na primeira vez que a partida aparece encerrada. */
  private async finishedAt(matchId: number, now: Date) {
    const [m] = await this.db
      .select({ finishedAtUtc: t.matches.finishedAtUtc })
      .from(t.matches)
      .where(eq(t.matches.id, matchId));
    if (m?.finishedAtUtc) return m.finishedAtUtc;
    await this.db.update(t.matches).set({ finishedAtUtc: now }).where(eq(t.matches.id, matchId));
    return now;
  }

  private async markErrors(
    rows: { matchId: number; consecutiveErrors: number }[],
    now: Date,
    message: string,
  ) {
    this.stats.errors++;
    for (const r of rows) {
      const errors = Math.min(100, r.consecutiveErrors + 1);
      await this.db
        .update(t.syncState)
        .set({
          consecutiveErrors: errors,
          lastError: message.slice(0, 255),
          nextPollAt: nextPollAt('LIVE', now, this.intervals, errors),
        })
        .where(eq(t.syncState.matchId, r.matchId));
    }
  }

  /** Resumo para a rota de diagnóstico. */
  async summary() {
    const rows = await this.db
      .select({ tier: t.syncState.pollTier, count: sql<number>`COUNT(*)` })
      .from(t.syncState)
      .innerJoin(t.matches, eq(t.matches.id, t.syncState.matchId))
      .where(eq(t.matches.provider, this.provider.name))
      .groupBy(t.syncState.pollTier);
    return {
      provider: this.provider.name,
      calendarDay: this.calendarDay,
      tiers: Object.fromEntries(rows.map((r) => [r.tier, Number(r.count)])),
      ...this.stats,
    };
  }
}
