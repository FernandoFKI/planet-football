import { describe, expect, it } from 'vitest';
import {
  normalizeLeaders,
  normalizeTransfers,
  plausibleLeaders,
  seasonClub,
} from '../src/ingestion/leaders';

// Formato da API-Football (/players/topscorers), com dados de teste.
const stat = (
  team: number,
  league: number,
  games: number,
  goals: number,
  assists = 0,
  pens = 0,
) => ({
  team: { id: team, name: `Time ${team}`, logo: '' },
  league: { id: league, season: 2030 },
  games: { appearences: games, position: 'Attacker' },
  goals: { total: goals, assists },
  penalty: { scored: pens },
});
const row = (id: number, ...statistics: ReturnType<typeof stat>[]) => ({
  player: {
    id,
    name: `Jogador ${id}`,
    photo: `https://media.api-sports.io/football/players/${id}.png`,
  },
  statistics,
});

describe('líderes oficiais da temporada', () => {
  it('lê jogador, clube, gols, pênaltis, assistências e jogos da liga pedida', () => {
    const [l] = normalizeLeaders([row(1, stat(10, 71, 30, 12, 3, 2), stat(10, 13, 8, 4))], '71');
    expect(l).toEqual({
      player: {
        externalId: '1',
        name: 'Jogador 1',
        photoUrl: 'https://media.api-sports.io/football/players/1.png',
        position: 'FW',
      },
      team: { externalId: '10', name: 'Time 10' },
      goals: 12,
      penalties: 2,
      assists: 3,
      appearances: 30,
    });
  });

  it('soma quem trocou de clube na liga; o clube é o de mais jogos', () => {
    const [l] = normalizeLeaders([row(2, stat(10, 71, 10, 3), stat(20, 71, 20, 5))], '71');
    expect(l.goals).toBe(8);
    expect(l.appearances).toBe(30);
    expect(l.team?.externalId).toBe('20');
  });

  it('entrada idêntica repetida (duplicata do provedor) conta uma vez só', () => {
    const [l] = normalizeLeaders([row(3, stat(10, 71, 30, 1, 6), stat(20, 71, 30, 1, 6))], '71');
    expect(l.assists).toBe(6);
    expect(l.appearances).toBe(30);
  });

  it('ignora jogador sem estatística da liga', () => {
    expect(normalizeLeaders([row(4, stat(10, 13, 5, 9))], '71')).toEqual([]);
  });

  it('descarta quem tem mais jogos do que o clube disputou', () => {
    const list = normalizeLeaders(
      [row(5, stat(10, 71, 62, 16)), row(6, stat(10, 71, 35, 15))],
      '71',
    );
    const { kept, dropped } = plausibleLeaders(list, () => 38);
    expect(kept.map((l) => l.player.externalId)).toEqual(['6']);
    expect(dropped[0].reason).toBe('62 jogos, mas Time 10 disputou 38 na temporada');
  });

  it('sem saber quantos jogos o clube fez, mantém', () => {
    const list = normalizeLeaders([row(7, stat(10, 71, 62, 16))], '71');
    expect(plausibleLeaders(list, () => null).kept).toHaveLength(1);
  });

  it('linha idêntica em outro clube fica anotada (cópia para o clube novo)', () => {
    const [l] = normalizeLeaders([row(8, stat(10, 71, 33, 15), stat(20, 71, 33, 15))], '71');
    expect(l.goals).toBe(15);
    expect(l.team?.externalId).toBe('10');
    expect(l.alsoListedFor).toEqual([{ externalId: '20', name: 'Time 20' }]);
  });

  it('linha única não anota outros clubes', () => {
    const [l] = normalizeLeaders([row(9, stat(10, 71, 33, 15))], '71');
    expect(l).not.toHaveProperty('alsoListedFor');
  });
});

describe('clube da temporada de quem aparece em dois clubes', () => {
  const end = '2031-05-25';

  it('vale o único clube com o jogador nas escalações da temporada', () => {
    expect(seasonClub(['10', '20'], new Set(['20']), null, end)).toBe('20');
  });

  it('sem escalações, tira o clube para onde ele foi depois da temporada', () => {
    const transfers = normalizeTransfers([
      {
        transfers: [
          { date: '2031-07-01', teams: { in: { id: 20 }, out: { id: 10 } } },
          { date: '2028-01-15', teams: { in: { id: 10 }, out: { id: 99 } } },
        ],
      },
    ]);
    expect(transfers).toEqual([
      { date: '2031-07-01', toTeam: '20' },
      { date: '2028-01-15', toTeam: '10' },
    ]);
    expect(seasonClub(['10', '20'], new Set(), transfers, end)).toBe('10');
  });

  it('sem como decidir, não chuta', () => {
    expect(seasonClub(['10', '20'], new Set(), null, end)).toBeNull();
    expect(seasonClub(['10', '20'], new Set(['10', '20']), [], end)).toBeNull();
  });
});
