import { describe, expect, it } from 'vitest';
import type { MatchSummaryDTO } from '@pf/shared';
import { summarizeHeadToHead } from '../src/services/headToHead';

const club = (id: number) => ({
  id,
  name: `C${id}`,
  shortName: null,
  logoUrl: null,
  primaryColor: null,
  secondaryColor: null,
  textColor: null,
});

let seq = 0;
function m(
  home: number,
  away: number,
  hs: number | null,
  as: number | null,
  date: string,
  status: MatchSummaryDTO['status'] = 'FINISHED',
): MatchSummaryDTO {
  return {
    id: ++seq,
    status,
    minute: null,
    extraMinute: null,
    scheduledAtUtc: `${date}T20:00:00.000Z`,
    home: club(home),
    away: club(away),
    homeScore: hs,
    awayScore: as,
    competition: { id: 1, name: 'Liga', logoUrl: null },
    season: '2024',
    round: null,
    stadium: null,
    location: null,
  };
}

describe('confronto direto', () => {
  const current = m(1, 2, null, null, '2024-10-01', 'SCHEDULED');
  const list = [
    current,
    m(1, 2, 2, 0, '2024-03-01'),
    m(2, 1, 1, 3, '2023-08-01'), // vitória do 1 fora de casa
    m(2, 1, 1, 1, '2023-02-01'),
    m(2, 1, 2, 0, '2022-05-01'),
    m(1, 3, 5, 0, '2022-01-01'), // outro adversário
    m(1, 2, null, null, '2025-01-01', 'SCHEDULED'),
  ];

  it('conta vitórias e gols pelo clube, não pelo mando', () => {
    const h = summarizeHeadToHead(list, 1, 2, current.id);
    expect(h).toMatchObject({
      played: 4,
      homeWins: 2,
      draws: 1,
      awayWins: 1,
      homeGoals: 6,
      awayGoals: 4,
    });
  });

  it('lista os encontros do mais recente ao mais antigo, sem a partida atual', () => {
    const h = summarizeHeadToHead(list, 1, 2, current.id, 3);
    expect(h.matches.map((x) => x.scheduledAtUtc.slice(0, 7))).toEqual([
      '2024-03',
      '2023-08',
      '2023-02',
    ]);
  });

  it('funciona do ponto de vista do visitante', () => {
    const h = summarizeHeadToHead(list, 2, 1, current.id);
    expect(h.homeWins).toBe(1);
    expect(h.awayWins).toBe(2);
  });
});
