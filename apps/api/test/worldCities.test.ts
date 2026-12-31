import { describe, expect, it } from 'vitest';
import { displayName, findWorldCity } from '../src/integrations/geo/worldCities';

// Base do GeoNames gerada por `npm run geo:cities` (Reino Unido).
describe('cidades fora do Brasil (GeoNames)', () => {
  it('acha as cidades dos estádios ingleses', () => {
    for (const name of ['Manchester', 'Liverpool', 'Newcastle upon Tyne', 'Brentford', 'Ipswich'])
      expect(findWorldCity(name, 'GB'), name).not.toBeNull();
  });

  it('lugar pequeno fora da base usa a cidade vizinha (Falmer → Brighton)', () => {
    expect(findWorldCity('Falmer', 'GB')?.name).toBe('Brighton');
  });

  it('traz coordenada e fuso', () => {
    const london = findWorldCity('London', 'GB')!;
    expect(london.timezone).toBe('Europe/London');
    expect(london.lat).toBeCloseTo(51.5, 0);
    expect(london.lng).toBeCloseTo(-0.1, 0);
  });

  it('nome repetido no país: fica o mais populoso', () => {
    expect(findWorldCity('birmingham', 'GB')!.population).toBeGreaterThan(900_000);
  });

  it('mostra o nome em português quando existe um consagrado', () => {
    expect(displayName(findWorldCity('London', 'GB')!)).toBe('Londres');
    expect(displayName(findWorldCity('Manchester', 'GB')!)).toBe('Manchester');
  });

  it('cidade de outro país ou fora da base: null', () => {
    expect(findWorldCity('London', 'BR')).toBeNull();
    expect(findWorldCity('Cidade Inexistente', 'GB')).toBeNull();
  });
});
