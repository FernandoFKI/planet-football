import { describe, expect, it } from 'vitest';
import { computeTable, type FinishedMatch } from '../src/domain/standings';

let day = 0;
const m = (home: number, away: number, hs: number, as: number): FinishedMatch => ({
  homeTeamId: home,
  awayTeamId: away,
  homeScore: hs,
  awayScore: as,
  scheduledAtUtc: new Date(Date.UTC(2024, 3, 1 + day++)),
});

describe('computeTable', () => {
  it('soma pontos, gols e saldo', () => {
    const t = computeTable([m(1, 2, 4, 1), m(2, 3, 1, 1), m(3, 1, 0, 2)]);
    expect(t.map((r) => r.teamId)).toEqual([1, 3, 2]);
    expect(t[0]).toMatchObject({
      played: 2,
      wins: 2,
      points: 6,
      goalsFor: 6,
      goalsAgainst: 1,
      goalDifference: 5,
    });
    expect(t[2]).toMatchObject({ points: 1, draws: 1, losses: 1, goalDifference: -3 });
  });

  it('desempata por vitórias antes do saldo', () => {
    // time 1: 1V 1D 1E = 4 pts, saldo +4 ; time 2: 4 pts por 1V 1E? montamos:
    // A (10): 1 vitória + 1 empate = 4 pts, saldo +1
    // B (20): 0 vitórias + 4 empates = 4 pts, saldo 0... precisa jogos; usa 4 empates com terceiros
    const t = computeTable([
      m(10, 30, 1, 0),
      m(10, 31, 0, 0),
      m(20, 32, 2, 2),
      m(20, 33, 2, 2),
      m(20, 34, 2, 2),
      m(20, 35, 2, 2),
    ]);
    const a = t.findIndex((r) => r.teamId === 10);
    const b = t.findIndex((r) => r.teamId === 20);
    expect(t[a].points).toBe(4);
    expect(t[b].points).toBe(4);
    expect(a).toBeLessThan(b); // mais vitórias
  });

  it('desempata por saldo e depois gols marcados', () => {
    const t = computeTable([m(1, 9, 3, 0), m(2, 9, 1, 0), m(3, 9, 4, 1)]);
    // todos 3 pts e 1 vitória; saldo: 1=+3, 3=+3, 2=+1; gols: 3 marcou 4 > 1 marcou 3
    expect(t.slice(0, 3).map((r) => r.teamId)).toEqual([3, 1, 2]);
  });

  it('forma: últimos 5 do mais antigo ao mais recente', () => {
    const games = [
      m(1, 2, 1, 0),
      m(1, 2, 0, 1),
      m(1, 2, 0, 0),
      m(1, 2, 2, 0),
      m(1, 2, 3, 0),
      m(1, 2, 0, 2),
    ];
    expect(computeTable(games).find((r) => r.teamId === 1)!.form).toEqual([
      'L',
      'D',
      'W',
      'W',
      'L',
    ]);
  });

  it('inclui times sem jogos e desempata por nome', () => {
    const names: Record<number, string> = { 5: 'Vitória', 6: 'Atlético' };
    const t = computeTable([], [5, 6], (id) => names[id]);
    expect(t.map((r) => r.teamId)).toEqual([6, 5]);
    expect(t[0]).toMatchObject({ played: 0, points: 0, form: [] });
  });
});

describe('desempate por liga', () => {
  // 1 e 2 empatam com 6 pontos: 1 tem 2 vitórias e saldo -4; 2 tem 1 vitória e saldo +5
  const games = [
    m(1, 3, 1, 0),
    m(1, 4, 1, 0),
    m(5, 1, 3, 0),
    m(6, 1, 3, 0),
    m(2, 3, 5, 0),
    m(2, 4, 0, 0),
    m(2, 5, 0, 0),
    m(2, 6, 0, 0),
  ];

  it('Brasileirão: vitórias antes do saldo', () => {
    expect(
      computeTable(games)
        .slice(0, 2)
        .map((r) => r.teamId),
    ).toEqual([1, 2]);
  });

  it('Premier League: saldo antes; vitórias não contam', () => {
    const t = computeTable(games, [], String, ['goalDifference', 'goalsFor']);
    expect(t.slice(0, 2).map((r) => r.teamId)).toEqual([2, 1]);
  });
});
