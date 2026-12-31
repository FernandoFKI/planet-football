/**
 * Regras de desempate e de fases das ligas da etapa "Mundo" (d e e), com partidas
 * de teste (times numerados, sem dados reais).
 */
import { describe, expect, it } from 'vitest';
import { computeTable, pairKey, type FinishedMatch } from '../src/domain/standings';
import {
  countsInLeagueTable,
  roundLabel,
  roundOrder,
  roundStage,
  PLAYOFF_LABEL,
} from '../src/domain/rounds';
import {
  groupZones,
  standingZones,
  tiebreaksFor,
  zoneAt,
} from '../src/integrations/catalog/competitions';

let day = 0;
const m = (home: number, away: number, hs: number, as: number): FinishedMatch => ({
  homeTeamId: home,
  awayTeamId: away,
  homeScore: hs,
  awayScore: as,
  scheduledAtUtc: new Date(Date.UTC(2024, 7, 1 + day++)),
});
const order = (rows: { teamId: number }[]) => rows.map((r) => r.teamId);

/**
 * 1 e 2 empatam em pontos (7). 2 tem saldo geral melhor (+5 contra +1), mas 1
 * ganhou o confronto direto (1 x 0 e 0 x 0).
 */
const tiedOnPoints = [
  m(1, 2, 1, 0),
  m(2, 1, 0, 0),
  m(1, 3, 0, 1), // 1: V, E, D, V = 7 pts
  m(1, 4, 1, 0),
  m(2, 3, 5, 0), // 2: D, E, V, V = 7 pts, saldo +5
  m(2, 4, 1, 0),
];

describe('desempate por confronto direto', () => {
  it('La Liga e Serie A: o confronto direto vem antes do saldo', () => {
    for (const league of ['140', '135']) {
      const t = computeTable(tiedOnPoints, [], undefined, tiebreaksFor('api-football', league));
      expect(order(t).slice(0, 2)).toEqual([1, 2]);
    }
  });

  it('Premier League e Bundesliga: o saldo vem antes', () => {
    for (const league of ['39', '78']) {
      const t = computeTable(tiedOnPoints, [], undefined, tiebreaksFor('api-football', league));
      expect(order(t).slice(0, 2)).toEqual([2, 1]);
    }
  });

  it('sem os dois jogos entre eles, o confronto direto não vale (vai para o saldo)', () => {
    const pending = new Set([pairKey(1, 2)]);
    const firstLegOnly = tiedOnPoints.filter((x) => !(x.homeTeamId === 2 && x.awayTeamId === 1));
    // 1 x 2 ainda por jogar no returno: 1 tem 6 pts, 2 tem 6 pts; 2 tem saldo melhor
    const t = computeTable(firstLegOnly, [], undefined, tiebreaksFor('api-football', '140'), {
      pendingPairs: pending,
    });
    expect(order(t).slice(0, 2)).toEqual([2, 1]);
  });

  it('três empatados: mini-tabela com os jogos entre eles', () => {
    // 5, 6 e 7 com 6 pts. Entre eles, cada um ganhou um jogo (3 pts) e o saldo
    // decide: 7 (+2), 6 (0), 5 (-2). No saldo geral, 5 e 7 têm +3 e 6, +1.
    const games = [
      m(5, 6, 1, 0),
      m(6, 7, 1, 0),
      m(7, 5, 3, 0),
      m(5, 8, 5, 0),
      m(6, 8, 1, 0),
      m(7, 8, 1, 0),
    ];
    expect(order(computeTable(games, [], undefined, tiebreaksFor('api-football', '135')))).toEqual([
      7, 6, 5, 8,
    ]);
    // Premier League: saldo (5 e 7), gols (5 fez 6, 7 fez 4), depois o 6
    expect(order(computeTable(games, [], undefined, tiebreaksFor('api-football', '39')))).toEqual([
      5, 7, 6, 8,
    ]);
  });

  it('Ligue 1: saldo primeiro e, empatado, o confronto direto', () => {
    const sameGoalDifference = [
      m(1, 2, 2, 1), // 1 vence o confronto
      m(2, 1, 1, 1),
      m(2, 3, 2, 0), // 2 compensa contra o 3
      m(1, 3, 1, 0),
    ];
    const t = computeTable(sameGoalDifference, [], undefined, tiebreaksFor('api-football', '61'));
    expect(t.find((r) => r.teamId === 1)!.points).toBe(7);
    expect(t.find((r) => r.teamId === 2)!.points).toBe(4);
    expect(order(t)[0]).toBe(1);
  });

  it('Libertadores: gols fora de casa depois do saldo e dos gols', () => {
    // 1 e 2: 3 pts, saldo 0, 2 gols; 2 marcou fora
    const t = computeTable(
      [m(1, 3, 2, 0), m(4, 1, 2, 0), m(3, 2, 0, 2), m(2, 4, 0, 2)],
      [],
      undefined,
      tiebreaksFor('api-football', '13'),
    );
    expect(t.find((r) => r.teamId === 2)!.awayGoalsFor).toBe(2);
    expect(order(t).indexOf(2)).toBeLessThan(order(t).indexOf(1));
  });
});

describe('fases e rodadas', () => {
  it('nomes em português', () => {
    expect(roundLabel('Regular Season - 12')).toBe('Rodada 12');
    expect(roundLabel('Group Stage - 3')).toBe('Grupos, rodada 3');
    expect(roundLabel('Round of 16')).toBe('Oitavas de final');
    expect(roundLabel('Quarter-finals')).toBe('Quartas de final');
    expect(roundLabel('Semi-finals')).toBe('Semifinal');
    expect(roundLabel('Final')).toBe('Final');
    expect(roundLabel('1st Round')).toBe('Primeira fase');
    expect(roundLabel('Relegation Round')).toBe(PLAYOFF_LABEL);
    expect(roundLabel('Knockout Round Play-offs')).toBe('Playoff do mata-mata');
    expect(roundLabel(null)).toBeNull();
  });

  it('o playoff de rebaixamento fica fora da tabela de pontos corridos', () => {
    expect(countsInLeagueTable('Rodada 34')).toBe(true);
    expect(countsInLeagueTable(null)).toBe(true); // dados antigos sem rodada
    expect(countsInLeagueTable(PLAYOFF_LABEL)).toBe(false);
    expect(countsInLeagueTable('Relegation Round')).toBe(false);
    expect(countsInLeagueTable('Grupos, rodada 1')).toBe(false);
    expect(roundStage('Oitavas de final')).toBe('KNOCKOUT');
    expect(roundStage('Primeira fase')).toBe('QUALIFYING');
  });

  it('ordem: preliminares, grupos, mata-mata e playoff', () => {
    const rounds = [
      'Final',
      'Grupos, rodada 2',
      'Oitavas de final',
      'Primeira fase',
      'Grupos, rodada 10',
      'Semifinal',
      PLAYOFF_LABEL,
      'Quartas de final',
    ];
    expect([...rounds].sort((a, b) => roundOrder(a) - roundOrder(b))).toEqual([
      'Primeira fase',
      'Grupos, rodada 2',
      'Grupos, rodada 10',
      'Oitavas de final',
      'Quartas de final',
      'Semifinal',
      'Final',
      PLAYOFF_LABEL,
    ]);
  });
});

describe('faixas das ligas da Europa e dos grupos', () => {
  it('Bundesliga e Ligue 1: 16º no playoff, 17º e 18º rebaixados', () => {
    for (const league of ['78', '61']) {
      const z = standingZones('api-football', league, '2024');
      expect(zoneAt(z, 16)?.zone).toBe('RELEGATION_PLAYOFF');
      expect(zoneAt(z, 17)?.zone).toBe('RELEGATION');
      expect(zoneAt(z, 15)).toBeNull();
    }
    expect(zoneAt(standingZones('api-football', '61', '2024'), 4)?.zone).toBe('TOP_QUALIFYING');
  });

  it('La Liga 2024/25 com a vaga extra na Champions; Serie A com quatro', () => {
    expect(zoneAt(standingZones('api-football', '140', '2024'), 5)?.label).toBe('Champions League');
    expect(zoneAt(standingZones('api-football', '140', '2023'), 5)?.label).toBe('Europa League');
    expect(zoneAt(standingZones('api-football', '135', '2024'), 5)?.label).toBe('Europa League');
    expect(zoneAt(standingZones('api-football', '135', '2024'), 18)?.zone).toBe('RELEGATION');
  });

  it('grupos da Libertadores: 2 às oitavas, o 3º à Sul-Americana', () => {
    const z = groupZones('api-football', '13');
    expect(zoneAt(z, 2)?.label).toBe('Oitavas de final');
    expect(zoneAt(z, 3)?.label).toBe('Sul-Americana');
    expect(zoneAt(z, 4)).toBeNull();
  });
});
