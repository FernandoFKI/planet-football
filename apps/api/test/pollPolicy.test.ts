import { describe, expect, it } from 'vitest';
import { classifyTier, DEFAULT_INTERVALS, nextPollAt } from '../src/live/pollPolicy';

const now = new Date('2026-10-16T20:00:00Z');
const at = (iso: string) => new Date(iso);
const m = (
  status: Parameters<typeof classifyTier>[0]['status'],
  start: string,
  finished: string | null = null,
) => ({
  status,
  scheduledAtUtc: at(start),
  finishedAtUtc: finished ? at(finished) : null,
});

describe('classifyTier', () => {
  it('agendada: longe = SCHEDULED; até 2 h = UPCOMING', () => {
    expect(classifyTier(m('SCHEDULED', '2026-10-17T20:00:00Z'), now)).toBe('SCHEDULED');
    expect(classifyTier(m('SCHEDULED', '2026-10-16T21:30:00Z'), now)).toBe('UPCOMING');
  });

  it('passou do horário sem começar: consulta como ao vivo por 3 h', () => {
    expect(classifyTier(m('SCHEDULED', '2026-10-16T19:50:00Z'), now)).toBe('LIVE');
    expect(classifyTier(m('SCHEDULED', '2026-10-16T16:00:00Z'), now)).toBe('DONE');
  });

  it('ao vivo, intervalo e suspensa = LIVE', () => {
    for (const s of ['LIVE', 'HALFTIME', 'SUSPENDED'] as const) {
      expect(classifyTier(m(s, '2026-10-16T19:00:00Z'), now)).toBe('LIVE');
    }
  });

  it('encerrada: COOLDOWN por 1 h, depois DONE', () => {
    expect(classifyTier(m('FINISHED', '2026-10-16T17:30:00Z', '2026-10-16T19:30:00Z'), now)).toBe(
      'COOLDOWN',
    );
    expect(classifyTier(m('FINISHED', '2026-10-16T15:00:00Z', '2026-10-16T17:00:00Z'), now)).toBe(
      'DONE',
    );
    // sem horário de fim: estima início + 2 h
    expect(classifyTier(m('FINISHED', '2026-10-16T17:30:00Z'), now)).toBe('COOLDOWN');
  });

  it('adiada ou cancelada = DONE', () => {
    expect(classifyTier(m('POSTPONED', '2026-10-16T21:00:00Z'), now)).toBe('DONE');
    expect(classifyTier(m('CANCELLED', '2026-10-16T21:00:00Z'), now)).toBe('DONE');
  });
});

describe('nextPollAt', () => {
  it('intervalos por faixa', () => {
    expect(nextPollAt('LIVE', now).getTime() - now.getTime()).toBe(DEFAULT_INTERVALS.liveMs);
    expect(nextPollAt('UPCOMING', now).getTime() - now.getTime()).toBe(
      DEFAULT_INTERVALS.upcomingMs,
    );
  });

  it('agendada acorda quando entra na janela de 2 h', () => {
    const next = nextPollAt('SCHEDULED', now, DEFAULT_INTERVALS, 0, at('2026-10-16T23:00:00Z'));
    expect(next.toISOString()).toBe('2026-10-16T21:00:00.000Z');
  });

  it('erros seguidos aumentam a espera até 5 min', () => {
    const wait = (errors: number) =>
      nextPollAt('LIVE', now, DEFAULT_INTERVALS, errors).getTime() - now.getTime();
    expect(wait(1)).toBe(60_000);
    expect(wait(2)).toBe(120_000);
    expect(wait(10)).toBe(5 * 60_000);
  });
});
