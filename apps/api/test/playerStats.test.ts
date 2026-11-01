import { describe, expect, it } from 'vitest';
import { aggregatePlayer, usualPosition } from '../src/services/playerStats';

const ev = (matchId: number, type: string, role: 'player' | 'assist', teamId = 10) => ({
  matchId,
  type,
  teamId,
  asPlayer: role === 'player',
  asAssist: role === 'assist',
});

describe('números do jogador', () => {
  it('soma gols, pênaltis, assistências e cartões; gol contra fica à parte', () => {
    const { totals } = aggregatePlayer(
      [
        { matchId: 1, teamId: 10, starter: true },
        { matchId: 2, teamId: 10, starter: true },
      ],
      [
        ev(1, 'GOAL', 'player'),
        ev(1, 'PENALTY_GOAL', 'player'),
        ev(2, 'GOAL', 'assist'),
        ev(2, 'OWN_GOAL', 'player', 20),
        ev(2, 'SECOND_YELLOW', 'player'),
      ],
    );
    expect(totals).toEqual({
      appearances: 2,
      starts: 2,
      goals: 2,
      penaltyGoals: 1,
      ownGoals: 1,
      assists: 1,
      yellowCards: 1,
      redCards: 1,
    });
  });

  it('reserva só conta jogo se entrou; quem sai não ganha jogo extra', () => {
    const { totals, lines } = aggregatePlayer(
      [
        { matchId: 1, teamId: 10, starter: false }, // entrou
        { matchId: 2, teamId: 10, starter: false }, // ficou no banco
        { matchId: 3, teamId: 10, starter: true }, // titular, saiu
      ],
      [ev(1, 'SUBSTITUTION', 'assist'), ev(3, 'SUBSTITUTION', 'player')],
    );
    expect(totals.appearances).toBe(2);
    expect(totals.starts).toBe(1);
    expect(lines.map((l) => l.matchId).sort()).toEqual([1, 3]);
  });

  it('sem escalação importada, o gol ainda conta a partida e o clube', () => {
    const { totals, lines } = aggregatePlayer([], [ev(7, 'GOAL', 'player', 33)]);
    expect(totals.appearances).toBe(1);
    expect(lines[0]).toMatchObject({ matchId: 7, clubId: 33, started: false, goals: 1 });
  });
});

describe('posição do jogador', () => {
  it('usa a posição mais frequente das escalações', () => {
    const row = (position: string) => ({ matchId: 1, teamId: 1, starter: true, position });
    expect(usualPosition([row('M'), row('F'), row('F')])).toBe('FW');
    expect(usualPosition([row('GK'), row('GK')])).toBe('GK');
    expect(usualPosition([])).toBeNull();
  });
});
