import { describe, expect, it } from 'vitest';
import { parseAppPath } from './routes';

describe('parseAppPath', () => {
  it('reconhece os níveis do globo', () => {
    expect(parseAppPath('/')).toEqual({ page: 'explore', level: 'planet' });
    expect(parseAppPath('/country/br')).toEqual({
      page: 'explore',
      level: 'country',
      countryCode: 'BR',
    });
    expect(parseAppPath('/region/BR-SP/')).toEqual({
      page: 'explore',
      level: 'region',
      countryCode: 'BR',
      regionId: 'BR-SP',
    });
  });

  it('reconhece páginas de entidade e listas', () => {
    expect(parseAppPath('/stadium/12')).toEqual({ page: 'stadium', id: 12 });
    expect(parseAppPath('/stadium/12/3d')).toEqual({ page: 'stadium3d', id: 12 });
    expect(parseAppPath('/match/1')).toEqual({ page: 'match', id: 1 });
    expect(parseAppPath('/club/7')).toEqual({ page: 'club', id: 7 });
    expect(parseAppPath('/player/9')).toEqual({ page: 'player', id: 9 });
    expect(parseAppPath('/live')).toEqual({ page: 'live' });
    expect(parseAppPath('/agenda')).toEqual({ page: 'agenda' });
    expect(parseAppPath('/search')).toEqual({ page: 'search' });
    expect(parseAppPath('/competition/3')).toEqual({ page: 'competition', id: 3 });
    expect(parseAppPath('/competitions')).toEqual({ page: 'competitions' });
  });

  it('marca caminhos inválidos', () => {
    expect(parseAppPath('/country/brasil').page).toBe('unknown');
    expect(parseAppPath('/region/SP').page).toBe('unknown');
    expect(parseAppPath('/match/abc').page).toBe('unknown');
  });
});
