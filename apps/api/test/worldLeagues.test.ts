import { describe, expect, it } from 'vitest';
import { seasonLabel } from '@pf/shared';
import { standingZones, zoneAt } from '../src/integrations/catalog/competitions';
import { isBrazil, iso2ForProviderCountry } from '../src/ingestion/location';

describe('país do provedor', () => {
  it('as nações do Reino Unido viram GB; os demais pelo nome em inglês', () => {
    expect(iso2ForProviderCountry('England')).toBe('GB');
    expect(iso2ForProviderCountry('Scotland')).toBe('GB');
    expect(iso2ForProviderCountry('Spain')).toBe('ES');
    expect(iso2ForProviderCountry('Brazil')).toBe('BR');
    expect(iso2ForProviderCountry('Atlântida')).toBeNull();
    expect(iso2ForProviderCountry(null)).toBeNull();
  });

  it('sem país, vale o Brasil (dados antigos); com país, só o Brasil é Brasil', () => {
    expect(isBrazil(null)).toBe(true);
    expect(isBrazil('Brazil')).toBe(true);
    expect(isBrazil('England')).toBe(false);
  });
});

describe('faixas da tabela', () => {
  it('a temporada com regra própria vence a regra da competição', () => {
    const pl2024 = standingZones('api-football', '39', '2024');
    expect(zoneAt(pl2024, 5)?.label).toBe('Champions League');
    expect(zoneAt(pl2024, 6)?.label).toBe('Europa League');
    expect(zoneAt(pl2024, 7)?.label).toBe('Conference League');
    expect(zoneAt(pl2024, 10)).toBeNull();
    expect(zoneAt(pl2024, 18)?.zone).toBe('RELEGATION');
    expect(zoneAt(standingZones('api-football', '39', '2023'), 5)?.label).toBe('Europa League');
  });

  it('o Brasileirão continua igual e liga sem regra não tem faixas', () => {
    const br = standingZones('api-football', '71', '2024');
    expect(zoneAt(br, 4)?.text).toBe('na zona da Libertadores');
    expect(zoneAt(br, 12)?.label).toBe('Sul-Americana');
    expect(standingZones('api-football', '999', '2024')).toEqual([]);
  });
});

describe('nome da temporada', () => {
  it('"2024/25" quando atravessa o ano; o nome quando é no ano civil ou sem datas', () => {
    expect(seasonLabel('2024', '2024-08-16', '2025-05-25')).toBe('2024/25');
    expect(seasonLabel('2024', '2024-04-13', '2024-12-08')).toBe('2024');
    expect(seasonLabel('2024', null, null)).toBe('2024');
    expect(seasonLabel('2099', new Date('2099-08-01'), new Date('2100-05-01'))).toBe('2099/00');
  });
});
