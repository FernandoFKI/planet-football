import { describe, expect, it } from 'vitest';
import type { SquadPlayerDTO } from '@pf/shared';
import {
  draftOptions,
  opponentRating,
  playerRating,
  runCampaign,
  scoreGuess,
  seeded,
  shuffle,
  simulateGame,
} from './logic';

const player = (
  id: number,
  position: SquadPlayerDTO['position'],
  extra: Partial<SquadPlayerDTO> = {},
) =>
  ({
    player: { id, name: `Jogador ${id}` },
    position,
    number: id,
    appearances: 10,
    starts: 8,
    goals: 0,
    assists: 0,
    ...extra,
  }) as SquadPlayerDTO;

describe('Placar exato', () => {
  it('3 pelo placar exato, 1 pelo resultado, 0 errando', () => {
    expect(scoreGuess([2, 1], [2, 1])).toBe(3);
    expect(scoreGuess([1, 0], [3, 1])).toBe(1);
    expect(scoreGuess([0, 0], [1, 1])).toBe(1);
    expect(scoreGuess([1, 0], [0, 2])).toBe(0);
    expect(scoreGuess([1, 1], [1, 0])).toBe(0);
  });
});

describe('sorteio', () => {
  it('a mesma semente dá a mesma sequência', () => {
    const a = seeded(42);
    const b = seeded(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(seeded(1)()).not.toBe(seeded(2)());
  });

  it('embaralha sem perder ninguém', () => {
    const list = [1, 2, 3, 4, 5, 6];
    const out = shuffle(list, seeded(7));
    expect([...out].sort()).toEqual(list);
    expect(list).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('Time do sorteio', () => {
  it('força pelos números, entre 40 e 95', () => {
    expect(playerRating(player(1, 'FW', { appearances: 0, starts: 0 }))).toBe(45);
    expect(playerRating(player(2, 'FW', { appearances: 15, goals: 10, assists: 5 }))).toBe(95);
    const keeper = playerRating(player(3, 'GK', { appearances: 10, starts: 10 }));
    expect(keeper).toBeGreaterThan(playerRating(player(4, 'DF', { appearances: 10 })));
  });

  it('oferece jogadores da posição da vaga, sem repetir quem já foi escolhido', () => {
    const squad = [player(1, 'GK'), player(2, 'GK'), player(3, 'DF'), player(4, 'FW')];
    const gk = draftOptions(squad, 'GK', seeded(1));
    expect(gk.every((p) => p.position === 'GK')).toBe(true);
    expect(draftOptions(squad, 'GK', seeded(1), new Set([1, 2])).length).toBeGreaterThan(0);
    // sem goleiro livre: qualquer posição
    expect(
      draftOptions(squad, 'GK', seeded(1), new Set([1, 2])).every((p) => p.position !== 'GK'),
    ).toBe(true);
    expect(draftOptions(squad, 'MF', seeded(1)).length).toBe(4);
  });

  it('adversário mais forte com mais pontos por jogo', () => {
    expect(opponentRating(2.5)).toBeGreaterThan(opponentRating(1));
    expect(opponentRating(null)).toBe(opponentRating(1.3));
  });

  it('empate vai aos pênaltis e sempre tem vencedor', () => {
    const rand = seeded(3);
    for (let i = 0; i < 200; i++) {
      const g = simulateGame(70, 70, rand);
      if (g.you === g.them) {
        expect(g.penalties).not.toBeNull();
        expect(g.penalties![0]).not.toBe(g.penalties![1]);
        expect(g.won).toBe(g.penalties![0] > g.penalties![1]);
      } else expect(g.won).toBe(g.you > g.them);
    }
  });

  it('time mais forte ganha mais vezes', () => {
    const rand = seeded(11);
    let strong = 0;
    for (let i = 0; i < 400; i++) if (simulateGame(85, 55, rand).won) strong++;
    expect(strong / 400).toBeGreaterThan(0.7);
  });

  it('a campanha para na primeira derrota e campeão vence os três', () => {
    for (let seed = 1; seed < 40; seed++) {
      const c = runCampaign(70, [60, 70, 80], seeded(seed));
      expect(c.games.slice(0, -1).every((g) => g.won)).toBe(true);
      expect(c.champion).toBe(c.games.length === 3 && c.games.every((g) => g.won));
    }
  });
});
