import { describe, expect, it } from 'vitest';
import { flowEnd, flowPosition } from './MatchFlow';

describe('faixa do jogo', () => {
  it('acréscimo do 1º tempo fica antes do intervalo e não invade o 2º', () => {
    expect(flowPosition(45, 3, 95)).toBeGreaterThan(flowPosition(45, null, 95));
    expect(flowPosition(45, 9, 95)).toBeLessThan(flowPosition(46, null, 95));
  });

  it('a faixa cresce com os acréscimos do 2º tempo', () => {
    const ev = (minute: number, extraMinute: number | null) =>
      ({ minute, extraMinute }) as Parameters<typeof flowEnd>[0][number];
    expect(flowEnd([ev(30, null)], null)).toBe(95);
    expect(flowEnd([ev(90, 7)], null)).toBe(99);
    expect(flowPosition(90, 7, 99)).toBeLessThanOrEqual(100);
  });
});
