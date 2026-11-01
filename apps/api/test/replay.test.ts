import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normalizeSnapshot } from '../src/integrations/providers/api-football/normalizer';
import { ReplayProvider } from '../src/integrations/providers/replay/ReplayProvider';
import { buildClock, phaseAt } from '../src/integrations/providers/replay/timeline';

const recording = JSON.parse(
  readFileSync(new URL('./fixtures/api-football/fixture-1180459.json', import.meta.url), 'utf8'),
).response[0];

/** Replay com relógio controlado: `at(min)` posiciona no minuto de jogo. */
function replay(varDemo = false) {
  let now = 0;
  const p = new ReplayProvider({ recording, speed: 1, varDemo, now: () => now });
  const at = (secondsOfMatch: number) => {
    now = secondsOfMatch * 1000;
    return normalizeSnapshot(p.rawAt());
  };
  return { p, at };
}

describe('relógio do replay', () => {
  const clock = buildClock(recording.events);

  it('usa os acréscimos dos eventos (45+3 e 90+3)', () => {
    expect(clock.firstHalfEnd).toBe(49 * 60);
    expect(phaseAt(47 * 60 + 10, clock)).toEqual({ phase: '1H', elapsed: 45, extra: 3 });
    expect(phaseAt(clock.firstHalfEnd + 10, clock).phase).toBe('HT');
    expect(phaseAt(clock.end + 1, clock).phase).toBe('FT');
  });
});

describe('ReplayProvider', () => {
  it('começa 0 x 0 ao vivo e termina 4 x 1 encerrado, pelo mesmo normalizador', () => {
    const { p, at } = replay();
    const start = at(5);
    expect(start.match.status).toBe('LIVE');
    expect(start.match.externalId).toBe('replay-1180459');
    expect([start.match.homeScore, start.match.awayScore]).toEqual([0, 0]);

    const end = at(p.clock.end + 60);
    expect(end.match.status).toBe('FINISHED');
    expect([end.match.homeScore, end.match.awayScore]).toEqual([4, 1]);
    expect(end.events).toHaveLength(19);
  });

  it('gol do São Paulo aos 10 aparece no minuto certo', () => {
    const { at } = replay();
    expect(at(9 * 60).match.awayScore).toBe(0);
    expect(at(10 * 60).match.awayScore).toBe(1);
  });

  it('gol contra aos 33 conta para o Vasco', () => {
    const { at } = replay();
    expect(at(33 * 60).match.homeScore).toBe(1);
  });

  it('intervalo e estatísticas crescentes', () => {
    const { p, at } = replay();
    const ht = at(p.clock.firstHalfEnd + 30);
    expect(ht.match.status).toBe('HALFTIME');
    const shots = (s: typeof ht) =>
      s.statistics.find((x) => x.teamExternalId === '133' && x.statType === 'shots')!.valueNumeric;
    expect(shots(ht)).toBeLessThan(shots(at(p.clock.end + 1))!);
  });

  it('modo VAR: gol aparece aos 52 e some aos 55', () => {
    const { p, at } = replay(true);
    const second = p.clock.secondHalfStart;
    const before = at(second + 6 * 60).match.awayScore; // 51'
    expect(at(second + 7 * 60).match.awayScore).toBe(before! + 1); // 52'
    expect(at(second + 10 * 60).match.awayScore).toBe(before); // 55'
  });
});
