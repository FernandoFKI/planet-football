import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  mapEventType,
  mapStatus,
  normalizeSnapshot,
  normalizeTeamEntry,
  parseStatValue,
} from '../src/integrations/providers/api-football/normalizer';

const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/api-football/fixture-1180459.json', import.meta.url), 'utf8'),
).response[0];

describe('normalizer API-Football — partida 1180459 (Vasco 4 x 1 São Paulo)', () => {
  const snap = normalizeSnapshot(fixture, new Date('2024-06-23T03:00:00Z'));

  it('partida: status, placar, horário UTC, rodada e estádio', () => {
    const m = snap.match;
    expect(m.status).toBe('FINISHED');
    expect([m.homeScore, m.awayScore]).toEqual([4, 1]);
    expect(m.scheduledAtUtc.toISOString()).toBe('2024-06-23T00:30:00.000Z');
    expect(m.round).toBe('Rodada 11');
    expect(m.season).toBe('2024');
    expect(m.venue).toEqual({
      externalId: '19377',
      name: 'Estádio São Januário',
      city: 'Rio de Janeiro, Rio de Janeiro',
      capacity: null,
    });
    expect(m.home.externalId).toBe('133');
  });

  it('eventos: 19, com acréscimos e sem ID próprio', () => {
    expect(snap.events).toHaveLength(19);
    expect(snap.events.every((e) => e.externalId === null)).toBe(true);
    const goals = snap.events.filter((e) => e.type === 'GOAL' || e.type === 'OWN_GOAL');
    expect(goals).toHaveLength(5);
    expect(goals.at(-1)).toMatchObject({ minute: 90, extraMinute: 3 });
  });

  it('gol contra: time beneficiado, jogador adversário', () => {
    const own = snap.events.find((e) => e.type === 'OWN_GOAL')!;
    expect(own.teamExternalId).toBe('133'); // Vasco
    expect(own.player?.name).toBe('A. Franco'); // zagueiro do São Paulo
  });

  it('substituição: player sai, assist entra', () => {
    const sub = snap.events.find((e) => e.type === 'SUBSTITUTION')!;
    expect(sub.player?.name).toBe('Rodrigo Nestor');
    expect(sub.assist?.name).toBe('M. Araújo');
  });

  it('cartão guarda o motivo no detalhe', () => {
    expect(snap.events.find((e) => e.type === 'YELLOW')!.detail).toBe('Yellow Card (Foul)');
  });

  it('estatísticas: catálogo próprio, % vira número e null continua null', () => {
    const vasco = (t: string) =>
      snap.statistics.find((s) => s.teamExternalId === '133' && s.statType === t);
    expect(vasco('possession')?.valueNumeric).toBe(41);
    expect(vasco('xg')?.valueNumeric).toBe(1.28);
    expect(vasco('red_cards')?.valueNumeric).toBeNull();
    expect(snap.statistics.some((s) => s.statType.includes('prevented'))).toBe(false);
    expect(snap.statistics).toHaveLength(17 * 2);
  });

  it('escalações: 11 titulares, grid, posição e cor do uniforme', () => {
    const vasco = snap.lineups.find((l) => l.teamExternalId === '133')!;
    expect(vasco.formation).toBe('4-2-3-1');
    expect(vasco.coachName).toBe('Rafael Paiva');
    expect(vasco.kitPrimaryColor).toBe('#000000');
    expect(vasco.players.filter((p) => p.isStarter)).toHaveLength(11);
    expect(vasco.players[0]).toMatchObject({ position: 'GK', grid: '1:1', number: 1 });
    // pos nula na API (Mateus Carvalho) não quebra
    expect(vasco.players.find((p) => p.player.name === 'Mateus Carvalho')?.position).toBeNull();
  });
});

describe('mapeamentos', () => {
  it('status', () => {
    expect(mapStatus('2H')).toEqual({ status: 'LIVE', period: '2H' });
    expect(mapStatus('HT')).toEqual({ status: 'HALFTIME', period: 'HT' });
    expect(mapStatus('PEN')).toEqual({ status: 'FINISHED', period: null });
    expect(mapStatus('XYZ')).toBeNull();
  });

  it('W.O. e vitória decretada entram como encerradas (contam na tabela e no agregado)', () => {
    expect(mapStatus('WO')).toEqual({ status: 'FINISHED', period: null });
    expect(mapStatus('AWD')).toEqual({ status: 'FINISHED', period: null });
    expect(mapStatus('CANC')?.status).toBe('CANCELLED');
  });

  it('tipos de evento', () => {
    expect(mapEventType('Goal', 'Penalty')).toBe('PENALTY_GOAL');
    expect(mapEventType('Goal', 'Missed Penalty')).toBe('MISSED_PENALTY');
    expect(mapEventType('Card', 'Second Yellow card')).toBe('SECOND_YELLOW');
    expect(mapEventType('Card', 'Red Card')).toBe('RED');
    expect(mapEventType('Var', 'Goal cancelled')).toBe('VAR');
    expect(mapEventType('Foo', 'bar')).toBeNull();
  });

  it('valores de estatística', () => {
    expect(parseStatValue('59%')).toBe(59);
    expect(parseStatValue(7)).toBe(7);
    expect(parseStatValue(null)).toBeNull();
    expect(parseStatValue('n/a')).toBeNull();
  });

  it('time da lista /teams com estádio', () => {
    const t = normalizeTeamEntry({
      team: { id: 126, name: 'Sao Paulo', code: 'SAO', country: 'Brazil', logo: 'x.png' },
      venue: {
        id: 204,
        name: 'Estádio Cícero Pompeu de Toledo',
        city: 'São Paulo, São Paulo',
        capacity: 72039,
      },
    });
    expect(t.venue).toMatchObject({ externalId: '204', capacity: 72039 });
    expect(t.code).toBe('SAO');
  });
});
