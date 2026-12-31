import { describe, expect, it } from 'vitest';
import { localKickoff } from './format';

describe('localKickoff', () => {
  const kickoff = '2025-02-22T15:00:00Z';

  it('mostra o horário do estádio quando difere do de quem vê', () => {
    expect(localKickoff(kickoff, 'Europe/London', 'Londres', 'America/Sao_Paulo')).toBe(
      '15:00 em Londres',
    );
  });

  it('no mesmo fuso não repete o horário', () => {
    expect(localKickoff(kickoff, 'Europe/London', 'Londres', 'Europe/London')).toBeNull();
    expect(localKickoff(kickoff, 'America/Bahia', 'Salvador', 'America/Sao_Paulo')).toBeNull();
  });

  it('em outro dia, diz o dia da semana', () => {
    expect(
      localKickoff('2025-02-23T01:00:00Z', 'Europe/London', 'Londres', 'America/Sao_Paulo'),
    ).toBe('dom., 01:00 em Londres');
  });

  it('sem fuso ou sem cidade, nada', () => {
    expect(localKickoff(kickoff, null, 'Londres')).toBeNull();
    expect(localKickoff(kickoff, 'Europe/London', null)).toBeNull();
  });
});
