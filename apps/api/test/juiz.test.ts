/**
 * Casos de borda levantados na revisão do código (partidas de teste, times
 * numerados; nada aqui é resultado real).
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readStateFormats } from '../src/integrations/catalog/rules';
import { groupTables, resolveTie, type CupMatch } from '../src/domain/cup';
import { countsInLeagueTable, roundStage } from '../src/domain/rounds';
import { computeTable, type FinishedMatch } from '../src/domain/standings';
import { tiebreaksFor } from '../src/integrations/catalog/competitions';

let day = 0;
const m = (home: number, away: number, hs: number, as: number): FinishedMatch => ({
  homeTeamId: home,
  awayTeamId: away,
  homeScore: hs,
  awayScore: as,
  scheduledAtUtc: new Date(Date.UTC(2024, 7, 1 + day++)),
});
const order = (rows: { teamId: number }[]) => rows.map((r) => r.teamId);

let next = 1;
const cup = (
  round: string,
  home: number,
  away: number,
  score: [number, number] | null,
  extra: Partial<CupMatch> = {},
): CupMatch => ({
  id: next++,
  homeTeamId: home,
  awayTeamId: away,
  homeScore: score?.[0] ?? null,
  awayScore: score?.[1] ?? null,
  homePenalties: null,
  awayPenalties: null,
  status: score ? 'FINISHED' : 'SCHEDULED',
  round,
  scheduledAtUtc: new Date(Date.UTC(2024, 3, next)),
  ...extra,
});

describe('La Liga: três empatados', () => {
  it('a mini-tabela separa um; os outros dois seguem para o saldo geral', () => {
    const games = [
      // entre eles: 1 vence os dois; 2 e 3 empatam (iguais no mini)
      m(1, 2, 1, 0),
      m(1, 3, 1, 0),
      m(2, 3, 1, 1),
      // fora do mini: todos chegam a 7 pontos; 2 com saldo geral melhor que o 3
      m(1, 4, 0, 0),
      m(2, 4, 5, 0),
      m(2, 5, 1, 0),
      m(3, 4, 1, 0),
      m(3, 5, 1, 0),
    ];
    const t = computeTable(games, [], String, tiebreaksFor('api-football', '140'));
    const pts = Object.fromEntries(t.map((r) => [r.teamId, r.points]));
    expect([pts[1], pts[2], pts[3]]).toEqual([7, 7, 7]);
    expect(order(t).slice(0, 3)).toEqual([1, 2, 3]);
  });
});

describe('Bundesliga: gols fora depois do confronto direto', () => {
  it('empate em pontos, saldo, gols e confronto direto: decide o gol fora', () => {
    const games = [
      m(1, 2, 1, 1),
      m(2, 1, 1, 1),
      m(1, 3, 0, 2), // 1 perde em casa
      m(3, 1, 0, 2), // e ganha fora (2 gols fora)
      m(2, 3, 2, 0), // 2 ganha em casa
      m(3, 2, 2, 0), // e perde fora (0 gols fora)
    ];
    const t = computeTable(games, [], String, tiebreaksFor('api-football', '78'));
    const [r1, r2] = [t.find((r) => r.teamId === 1)!, t.find((r) => r.teamId === 2)!];
    expect([r1.points, r1.goalDifference, r1.goalsFor]).toEqual([
      r2.points,
      r2.goalDifference,
      r2.goalsFor,
    ]);
    expect(order(t).indexOf(1)).toBeLessThan(order(t).indexOf(2));
  });
});

describe('playoff fora da tabela', () => {
  it('textos do provedor e o nome gravado ficam fora; rodada comum conta', () => {
    for (const r of ['Relegation Round', 'Relegation Play-offs', 'Playoff de rebaixamento'])
      expect(countsInLeagueTable(r)).toBe(false);
    expect(countsInLeagueTable('Regular Season - 34')).toBe(true);
    expect(roundStage('Promotion Play-offs')).toBe('PLAYOFF');
  });
});

describe('Libertadores: mata-mata', () => {
  it('pênaltis no jogo de volta com o mando invertido ficam do lado certo', () => {
    const tie = resolveTie('Oitavas de final', [
      cup('Oitavas de final', 10, 20, [1, 0]),
      cup('Oitavas de final', 20, 10, [1, 0], { homePenalties: 4, awayPenalties: 2 }),
    ]);
    expect(tie.aggregate).toEqual([1, 1]);
    // A = 10 (mandante da ida); quem bateu melhor foi o 20, mandante da volta
    expect(tie.penalties).toEqual([2, 4]);
    expect(tie.winnerId).toBe(20);
  });

  it('agregado empatado e sem pênaltis gravados: sem vencedor (não chuta)', () => {
    const tie = resolveTie('Quartas de final', [
      cup('Quartas de final', 1, 2, [2, 1]),
      cup('Quartas de final', 2, 1, [1, 0]),
    ]);
    expect(tie.winnerId).toBeNull();
  });

  it('gol fora não desempata: 0 x 0 e 2 x 2 vai para os pênaltis', () => {
    const tie = resolveTie('Semifinal', [
      cup('Semifinal', 1, 2, [0, 0]),
      cup('Semifinal', 2, 1, [2, 2], { homePenalties: 5, awayPenalties: 4 }),
    ]);
    // pelo gol fora passaria o 1 (2 gols fora); sem a regra, decide a disputa de pênaltis
    expect(tie.winnerId).toBe(2);
  });

  it('jogo cancelado não entra; volta por jogar deixa sem vencedor', () => {
    const tie = resolveTie('Oitavas de final', [
      cup('Oitavas de final', 1, 2, [3, 0]),
      cup('Oitavas de final', 2, 1, null),
    ]);
    expect(tie.aggregate).toEqual([3, 0]);
    expect(tie.winnerId).toBeNull();
  });
});

describe('Libertadores: grupos com o calendário incompleto', () => {
  it('só a 1ª rodada no banco: o grupo oficial não se parte em dois', () => {
    const games = [
      cup('Grupos, rodada 1', 1, 2, [1, 0]),
      cup('Grupos, rodada 1', 3, 4, [0, 0]),
      cup('Grupos, rodada 1', 5, 6, [2, 1]),
      cup('Grupos, rodada 1', 7, 8, [1, 1]),
    ];
    const official = new Map([
      [1, 'Grupo A'],
      [2, 'Grupo A'],
      [3, 'Grupo A'],
      [4, 'Grupo A'],
      [5, 'Grupo B'],
      [6, 'Grupo B'],
      [7, 'Grupo B'],
      [8, 'Grupo B'],
    ]);
    const groups = groupTables(games, official);
    expect(groups.map((g) => g.name)).toEqual(['Grupo A', 'Grupo B']);
    expect(groups.map((g) => g.rows.length)).toEqual([4, 4]);
  });
});

describe('estaduais.json (casos da revisão)', () => {
  const base = {
    zones: [{ zone: 'RELEGATION', label: 'Rebaixamento', text: 'na zona', from: 15, to: 16 }],
    zonesStatus: 'confirmado',
    tiebreaks: ['wins'],
    tiebreakStatus: 'confirmado',
    sources: ['teste'],
  };
  const read = (rules: object) => {
    const file = join(mkdtempSync(join(tmpdir(), 'pf-juiz-')), 'e.json');
    writeFileSync(file, JSON.stringify({ x: { seasons: { '2024': rules } } }));
    return () => readStateFormats(file);
  };

  it('arquivo certo passa', () => {
    expect(read(base)()).toHaveProperty('x');
  });

  it('campo com nome errado não é ignorado em silêncio', () => {
    // "tiebreak" no lugar de "tiebreaks": antes o Zod descartava e valia a regra errada
    expect(read({ ...base, tiebreak: ['headToHead'] })).toThrow(/estaduais.json inválido/);
  });

  it('faixa com "from" maior que "to" é recusada', () => {
    const zones = [{ ...base.zones[0], from: 16, to: 15 }];
    expect(read({ ...base, zones })).toThrow(/from/);
  });
});
