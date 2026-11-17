import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { StandingsDTO } from '@pf/shared';
import { StandingsTable } from './StandingsTable';

const club = (id: number, name: string) => ({
  id,
  name,
  shortName: null,
  logoUrl: null,
  primaryColor: '#006437',
  secondaryColor: '#FFFFFF',
  textColor: '#FFFFFF',
});

const data: StandingsDTO = {
  season: '2024',
  matchesCounted: 2,
  zones: [{ zone: 'TOP', label: 'Libertadores', text: 'na zona da Libertadores', from: 1, to: 4 }],
  rows: [
    {
      position: 1,
      club: club(1, 'Botafogo'),
      played: 2,
      wins: 2,
      draws: 0,
      losses: 0,
      goalsFor: 5,
      goalsAgainst: 1,
      goalDifference: 4,
      points: 6,
      form: ['W', 'W'],
      zone: 'TOP',
      zoneText: 'na zona da Libertadores',
    },
    {
      position: 2,
      club: club(2, 'Palmeiras'),
      played: 2,
      wins: 0,
      draws: 1,
      losses: 1,
      goalsFor: 1,
      goalsAgainst: 3,
      goalDifference: -2,
      points: 1,
      form: ['D', 'L'],
      zone: null,
      zoneText: null,
    },
  ],
};

describe('StandingsTable', () => {
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <StandingsTable data={data} />
    </MemoryRouter>,
  );

  it('mostra pontos, saldo com sinal e link do clube', () => {
    expect(html).toContain('+4');
    expect(html).toContain('-2');
    expect(html).toContain('href="/club/1"');
  });

  it('forma em português e legenda das faixas', () => {
    expect(html).toContain('Últimos jogos: V V');
    expect(html).toContain('Últimos jogos: E D');
    expect(html).toContain('Libertadores');
    expect(html).toContain('2 partidas encerradas');
  });
});
