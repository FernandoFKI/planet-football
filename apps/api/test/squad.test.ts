import { describe, expect, it } from 'vitest';
import { buildSquad } from '../src/services/squad';

const row = (
  playerId: number,
  name: string,
  matchId: number,
  starter: boolean,
  position: string | null,
  shirtNumber: number | null,
) => ({
  playerId,
  name,
  matchId,
  starter,
  position,
  shirtNumber,
});

describe('elenco do clube', () => {
  const squad = buildSquad(
    [
      row(1, 'Léo Jardim', 1, true, 'GK', 1),
      row(1, 'Léo Jardim', 2, true, 'GK', 1),
      row(2, 'Vegetti', 1, true, 'FW', 99),
      row(2, 'Vegetti', 2, true, 'FW', 99),
      row(3, 'Rayan', 1, false, null, 77), // entrou
      row(3, 'Rayan', 2, false, null, 77), // ficou no banco
      row(4, 'Payet', 1, true, 'MF', 10),
    ],
    [
      { matchId: 1, type: 'SUBSTITUTION', playerId: 4, assistPlayerId: 3 },
      { matchId: 1, type: 'GOAL', playerId: 2, assistPlayerId: 4 },
      { matchId: 2, type: 'PENALTY_GOAL', playerId: 2, assistPlayerId: null },
    ],
  );

  it('ordena por posição e conta jogos de quem entrou', () => {
    expect(squad.map((p) => p.player.name)).toEqual(['Léo Jardim', 'Payet', 'Vegetti', 'Rayan']);
    expect(squad.find((p) => p.player.id === 3)).toMatchObject({
      appearances: 1,
      starts: 0,
      number: 77,
      position: null,
    });
  });

  it('soma gols e assistências', () => {
    expect(squad.find((p) => p.player.id === 2)).toMatchObject({
      goals: 2,
      appearances: 2,
      number: 99,
      position: 'FW',
    });
    expect(squad.find((p) => p.player.id === 4)).toMatchObject({ assists: 1 });
  });
});
