import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { MatchDTO, StadiumDTO } from '@pf/shared';
import { MatchPanel, shareText } from './match/MatchPanel';
import { StadiumPanel } from './stadium/StadiumPanel';
import { ApiRequestError } from '../services/api';
import { DisplayProvider } from '../app/display';
import { ClubCampaign } from './club/ClubCampaign';
import { HeadToHead } from './match/HeadToHead';

const vasco = {
  id: 1,
  name: 'Vasco da Gama',
  shortName: 'Vasco',
  logoUrl: null,
  primaryColor: '#000000',
  secondaryColor: '#FFFFFF',
  textColor: '#FFFFFF',
};
const saoPaulo = { ...vasco, id: 2, name: 'São Paulo', shortName: 'São Paulo' };

const match: MatchDTO = {
  id: 1,
  status: 'FINISHED',
  minute: 90,
  extraMinute: null,
  scheduledAtUtc: '2024-06-23T00:30:00.000Z',
  home: vasco,
  away: saoPaulo,
  homeScore: 4,
  awayScore: 1,
  competition: { id: 1, name: 'Brasileirão Série A', logoUrl: null },
  season: '2024',
  round: 'Rodada 11',
  stadium: {
    id: 1,
    name: 'Estádio São Januário',
    cityName: 'Rio de Janeiro',
    regionId: 'BR-RJ',
    countryCode: 'BR',
    timeZone: 'America/Sao_Paulo',
  },
  location: { lat: -22.9, lng: -43.17, source: 'CITY' },
  homePenalties: null,
  awayPenalties: null,
  startedAtUtc: null,
  finishedAtUtc: null,
};

const render = (node: React.ReactNode) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <DisplayProvider>{node}</DisplayProvider>
    </MemoryRouter>,
  );

describe('painéis', () => {
  it('partida mostra placar, status, competição e estádio', () => {
    const html = render(
      <MatchPanel state={{ status: 'success', data: match, error: null }} onClose={() => {}} />,
    );
    expect(html).toContain('Encerrado');
    expect(html).toContain('href="/competition/1"');
    expect(html).toMatch(/Brasileirão Série A<\/a>.*rodada 11/s);
    expect(html).toContain('2024');
    expect(html).toMatch(/4[\s\S]*–[\s\S]*1/);
    expect(html).toContain('Estádio São Januário');
    expect(html).toContain('href="/stadium/1"');
    expect(html).toContain('VG'); // escudo reserva sem logo
  });

  it('partida em carregamento e com erro', () => {
    expect(
      render(
        <MatchPanel state={{ status: 'loading', data: null, error: null }} onClose={() => {}} />,
      ),
    ).toContain('Carregando');
    const offline = new ApiRequestError(0, 'OFFLINE', 'x');
    expect(
      render(
        <MatchPanel state={{ status: 'error', data: null, error: offline }} onClose={() => {}} />,
      ),
    ).toContain('Não foi possível falar com o servidor');
  });

  it('estádio mostra cidade, capacidade e clube da casa', () => {
    const stadium: StadiumDTO = {
      id: 1,
      name: 'Estádio São Januário',
      capacity: 21880,
      cityName: 'Rio de Janeiro',
      regionId: 'BR-RJ',
      countryCode: 'BR',
      regionName: 'Rio de Janeiro',
      location: { lat: -22.9, lng: -43.17, source: 'CITY' },
      stadiumType: 'MEDIUM',
      tiers: 2,
      hasRoof: false,
      modelUrl: null,
      country: { code: 'BR', name: 'Brasil' },
      clubs: [vasco],
    };
    const html = render(
      <StadiumPanel
        id={1}
        state={{ status: 'success', data: stadium, error: null }}
        onClose={() => {}}
      />,
    );
    expect(html).toMatch(/21\.880[\s\S]*Capacidade|Capacidade[\s\S]*21\.880/);
    expect(html).toContain('href="/club/1"');
    expect(html).toContain('Localização aproximada: o alfinete fica no centro de Rio de Janeiro.');
    expect(html).not.toContain('GeoNames');
  });

  it('estádio fora do Brasil: cidade e país, sem estado', () => {
    const html = render(
      <StadiumPanel
        id={2}
        state={{
          status: 'success',
          data: {
            id: 2,
            name: 'Estádio de Teste',
            capacity: null,
            cityName: 'Londres',
            regionId: null,
            countryCode: 'GB',
            regionName: null,
            location: { lat: 51.55, lng: -0.1, source: 'STADIUM' },
            stadiumType: 'MEDIUM',
            tiers: 2,
            hasRoof: false,
            modelUrl: null,
            country: { code: 'GB', name: 'Reino Unido' },
            clubs: [],
          },
          error: null,
        }}
        onClose={() => {}}
      />,
    );
    expect(html).toContain('Londres, Reino Unido');
    expect(html).toContain('Voltar ao país');
    expect(html).not.toContain('Localização aproximada');
  });

  it('campanha do clube: posição, zona e números', () => {
    const html = render(
      <ClubCampaign
        campaign={{
          competition: { id: 1, name: 'Brasileirão Série A', logoUrl: null },
          season: '2024',
          seasonLabel: '2024',
          totalTeams: 20,
          row: {
            position: 4,
            club: vasco,
            played: 19,
            wins: 9,
            draws: 6,
            losses: 4,
            goalsFor: 28,
            goalsAgainst: 20,
            goalDifference: 8,
            points: 33,
            form: [],
            zone: 'TOP',
            zoneText: 'na zona da Libertadores',
          },
        }}
      />,
    );
    expect(html).toContain('4º');
    expect(html).toMatch(/de (<!-- -->)?20/);
    expect(html).toContain('na zona da Libertadores');
    expect(html).toContain('9-6-4');
    expect(html).toContain('+8');
  });

  it('retrospecto: placar de vitórias e primeiro encontro', () => {
    const empty = render(
      <HeadToHead
        data={{
          played: 0,
          homeWins: 0,
          draws: 0,
          awayWins: 0,
          homeGoals: 0,
          awayGoals: 0,
          matches: [],
        }}
        home={vasco}
        away={saoPaulo}
      />,
    );
    expect(empty).toContain('primeiro encontro');
    const html = render(
      <HeadToHead
        data={{
          played: 4,
          homeWins: 2,
          draws: 1,
          awayWins: 1,
          homeGoals: 6,
          awayGoals: 4,
          matches: [],
        }}
        home={vasco}
        away={saoPaulo}
      />,
    );
    expect(html).toContain('4 jogos');
    expect(html).toContain('1 empate');
    expect(html).toContain('Gols: 6 a 4');
  });

  it('texto para compartilhar a partida', () => {
    expect(shareText(match)).toBe('Vasco 4 x 1 São Paulo, Brasileirão Série A');
    expect(shareText({ ...match, status: 'SCHEDULED', homeScore: null, awayScore: null })).toBe(
      'Vasco x São Paulo, Brasileirão Série A',
    );
  });
});
