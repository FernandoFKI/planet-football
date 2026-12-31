/**
 * Libertadores: grupos e mata-mata calculados das partidas (times numerados,
 * partidas de teste; nada aqui é resultado real).
 */
import { describe, expect, it } from 'vitest';
import { groupTables, knockoutRounds, resolveTie, type CupMatch } from '../src/domain/cup';
import { normalizeGroupStandings } from '../src/ingestion/groups';

let next = 1;
const game = (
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

/** Grupo de 4 em turno e returno (6 rodadas), com os placares dados. */
function group(teams: [number, number, number, number], scores: [number, number][]) {
  const [a, b, c, d] = teams;
  const pairs: [number, number][] = [
    [a, b],
    [c, d],
    [a, c],
    [b, d],
    [a, d],
    [b, c],
    [b, a],
    [d, c],
    [c, a],
    [d, b],
    [d, a],
    [c, b],
  ];
  return pairs.map(([h, w], i) =>
    game(`Grupos, rodada ${Math.floor(i / 2) + 1}`, h, w, scores[i] ?? null),
  );
}

describe('grupos', () => {
  const g1 = group(
    [1, 2, 3, 4],
    [
      [2, 0],
      [1, 1],
      [1, 0],
      [0, 0],
      [3, 1],
      [2, 2],
      [1, 1],
      [0, 1],
      [0, 2],
      [1, 0],
      [0, 0],
      [1, 3],
    ],
  );
  const g2 = group([5, 6, 7, 8], []);

  it('separa os grupos pelos jogos e ordena a tabela de cada um', () => {
    const tables = groupTables([...g1, ...g2]);
    expect(tables).toHaveLength(2);
    expect(tables[0].rows.map((r) => r.teamId)[0]).toBe(1);
    expect(tables[0].rows.every((r) => r.played === 6)).toBe(true);
    expect(tables[1].rows.every((r) => r.played === 0)).toBe(true);
    // sem nome oficial: Grupo 1, Grupo 2 (pela ordem do primeiro jogo), marcados como provisórios
    expect(tables.map((t) => [t.name, t.provisional])).toEqual([
      ['Grupo 1', true],
      ['Grupo 2', true],
    ]);
  });

  it('usa o nome oficial quando o grupo inteiro tem o mesmo', () => {
    const official = new Map([
      [5, 'Grupo A'],
      [6, 'Grupo A'],
      [7, 'Grupo A'],
      [8, 'Grupo A'],
      [1, 'Grupo B'],
      [2, 'Grupo B'],
      [3, 'Grupo B'],
      [4, 'Grupo B'],
    ]);
    const tables = groupTables([...g1, ...g2], official);
    expect(tables.map((t) => t.name)).toEqual(['Grupo A', 'Grupo B']);
    expect(tables[0].provisional).toBe(false);
  });

  it('fases sem grupos não viram tabela', () => {
    expect(groupTables([game('Oitavas de final', 1, 2, [1, 0])])).toEqual([]);
  });

  it('lê os grupos da resposta de /standings (uma lista por grupo)', () => {
    const response = [
      {
        league: {
          standings: [
            [
              { team: { id: 10 }, group: 'Group A' },
              { team: { id: 11 }, group: 'Group A' },
            ],
            [{ team: { id: 12 }, group: 'CONMEBOL Libertadores: Group B' }],
          ],
        },
      },
    ];
    expect(normalizeGroupStandings(response)).toEqual([
      { teamExternalId: '10', group: 'Grupo A' },
      { teamExternalId: '11', group: 'Grupo A' },
      { teamExternalId: '12', group: 'Grupo B' },
    ]);
    // liga de pontos corridos: uma lista só, sem grupos
    expect(normalizeGroupStandings([{ league: { standings: [[{ team: { id: 1 } }]] } }])).toEqual(
      [],
    );
  });
});

describe('mata-mata', () => {
  it('agregado decide, sem gol fora de casa', () => {
    // 1 x 2: 2 x 1 na ida e 1 x 2 na volta: 3 x 3 no agregado, decide nos pênaltis
    const tie = resolveTie('Oitavas de final', [
      game('Oitavas de final', 1, 2, [2, 1]),
      game('Oitavas de final', 2, 1, [2, 1], { homePenalties: 4, awayPenalties: 5 }),
    ]);
    expect(tie.aggregate).toEqual([3, 3]);
    expect(tie.penalties).toEqual([5, 4]); // do ponto de vista do time A (1)
    expect(tie.winnerId).toBe(1);
  });

  it('vence quem fez mais gols no agregado', () => {
    const tie = resolveTie('Quartas de final', [
      game('Quartas de final', 3, 4, [0, 1]),
      game('Quartas de final', 4, 3, [1, 2]),
    ]);
    expect(tie.teamA).toBe(3);
    expect(tie.aggregate).toEqual([2, 2]);
    expect(tie.winnerId).toBeNull(); // 2 x 2 e sem pênaltis informados: sem decidir

    const clear = resolveTie('Quartas de final', [
      game('Quartas de final', 3, 4, [0, 1]),
      game('Quartas de final', 4, 3, [3, 2]),
    ]);
    expect(clear.winnerId).toBe(4);
  });

  it('final em jogo único e confronto com a volta por jogar', () => {
    const final = resolveTie('Final', [game('Final', 5, 6, [3, 1])]);
    expect(final.winnerId).toBe(5);

    const half = resolveTie('Semifinal', [
      game('Semifinal', 7, 8, [1, 0]),
      game('Semifinal', 8, 7, null),
    ]);
    expect(half.aggregate).toEqual([1, 0]);
    expect(half.winnerId).toBeNull();
  });

  it('agrupa por fase e na ordem da competição', () => {
    const rounds = knockoutRounds([
      game('Final', 1, 3, [1, 0]),
      game('Semifinal', 1, 2, [1, 0]),
      game('Semifinal', 2, 1, [0, 0]),
      game('Semifinal', 3, 4, [2, 0]),
      game('Semifinal', 4, 3, [1, 1]),
      game('Primeira fase', 9, 10, [0, 0]),
      game('Grupos, rodada 1', 1, 2, [0, 0]),
    ]);
    expect(rounds.map((r) => r.round)).toEqual(['Primeira fase', 'Semifinal', 'Final']);
    expect(rounds[1].ties.map((t) => t.winnerId)).toEqual([1, 3]);
  });
});
