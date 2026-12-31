import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { CompetitionSummaryDTO, StandingsDTO } from '@pf/shared';
import { CompetitionDirectory, CompetitionPicker } from './CompetitionDirectory';
import { fold, groupCompetitions, presentKinds } from './grouping';
import { LeagueStandings } from './StandingsTable';

let n = 0;
const comp = (
  name: string,
  kind: CompetitionSummaryDTO['kind'],
  country: [string, string] | null,
  tier: number | null = null,
): CompetitionSummaryDTO => ({
  id: ++n,
  name,
  logoUrl: null,
  matchCount: 10,
  kind,
  tier,
  country: country ? { code: country[0], name: country[1] } : null,
});
const BR: [string, string] = ['BR', 'Brasil'];
const GB: [string, string] = ['GB', 'Reino Unido'];
const list = [
  comp('Paulistão', 'STATE', BR),
  comp('Brasileirão Série B', 'LEAGUE', BR, 2),
  comp('Copa do Brasil', 'CUP', BR),
  comp('Brasileirão Série A', 'LEAGUE', BR, 1),
  comp('Championship', 'LEAGUE', GB, 2),
  comp('Premier League', 'LEAGUE', GB, 1),
  comp('Champions League', 'CONTINENTAL', null),
  comp('Copa Libertadores', 'CONTINENTAL', null),
  comp('MLS', 'LEAGUE', ['US', 'Estados Unidos'], 1),
];

describe('agrupamento de campeonatos', () => {
  it('continentais, Brasil e os outros países; ligas pela divisão, depois copas e estaduais', () => {
    const s = groupCompetitions(list);
    expect(s.map((x) => x.title)).toEqual([
      'Continentais',
      'Brasil',
      'Estados Unidos',
      'Reino Unido',
    ]);
    expect(s[1].items.map((c) => c.name)).toEqual([
      'Brasileirão Série A',
      'Brasileirão Série B',
      'Copa do Brasil',
      'Paulistão',
    ]);
    expect(s[3].items.map((c) => c.name)).toEqual(['Premier League', 'Championship']);
  });

  it('busca sem acento, por nome ou país, e filtro por tipo', () => {
    expect(fold('Paulistão')).toBe('paulistao');
    expect(groupCompetitions(list, 'paulistao').flatMap((s) => s.items.map((c) => c.name))).toEqual(
      ['Paulistão'],
    );
    expect(groupCompetitions(list, 'reino').flatMap((s) => s.items).length).toBe(2);
    expect(groupCompetitions(list, '', 'estaduais').map((s) => s.title)).toEqual(['Brasil']);
    expect(groupCompetitions(list, '', 'continentais')[0].items.length).toBe(2);
    expect(presentKinds(list)).toEqual(['todos', 'ligas', 'copas', 'estaduais', 'continentais']);
    expect(presentKinds([list[1], list[3]])).toEqual(['todos', 'ligas']);
  });
});

const render = (node: React.ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>);

describe('telas de campeonatos', () => {
  it('diretório: busca e filtro com muitos campeonatos, seções por país', () => {
    const html = render(<CompetitionDirectory list={list} />);
    expect(html).toContain('Buscar campeonato ou país…');
    expect(html).toContain('Estaduais');
    expect(html).toContain('Reino Unido');
    expect(html).toContain('Estadual, 10 partidas importadas');
    // com poucos, sem busca
    expect(render(<CompetitionDirectory list={list.slice(0, 2)} />)).not.toContain('Buscar');
  });

  it('seletor da agenda fechado mostra o escolhido, com aria-expanded', () => {
    const html = render(<CompetitionPicker list={list} value={list[4].id} onChange={() => {}} />);
    expect(html).toContain('Championship');
    expect(html).toContain('aria-expanded="false"');
    expect(render(<CompetitionPicker list={list} value={null} onChange={() => {}} />)).toContain(
      'Todos os campeonatos',
    );
  });

  it('classificação com conferências mostra cada uma e a geral, com os avisos', () => {
    const club = (id: number) => ({
      id,
      name: `Clube ${id}`,
      shortName: null,
      logoUrl: null,
      primaryColor: null,
      secondaryColor: null,
      textColor: null,
    });
    const row = (id: number, position: number) => ({
      position,
      club: club(id),
      played: 1,
      wins: 1,
      draws: 0,
      losses: 0,
      goalsFor: 1,
      goalsAgainst: 0,
      goalDifference: 1,
      points: 3,
      form: ['W' as const],
      zone: null,
      zoneText: null,
    });
    const data: StandingsDTO = {
      season: '2024',
      matchesCounted: 2,
      zones: [],
      rows: [row(1, 1), row(2, 2)],
      groups: [
        { name: 'Conferência Leste', provisional: false, rows: [row(1, 1)] },
        { name: 'Conferência Oeste', provisional: false, rows: [row(2, 1)] },
      ],
      groupZones: [{ zone: 'TOP', label: 'Playoffs', text: 'x', from: 1, to: 7 }],
      groupLabel: 'Conferência',
      rules: { confirmed: false, notes: ['Desempate a confirmar.'], sources: [] },
    };
    const html = render(<LeagueStandings data={data} />);
    expect(html).toContain('Conferência Leste');
    expect(html).toContain('Conferência Oeste');
    expect(html).toContain('Classificação geral');
    expect(html).toContain('Playoffs');
    expect(html).toContain('Desempate a confirmar.');
  });
});
