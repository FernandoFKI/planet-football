import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { findCountryAt, loadCountries } from './countries';
import { findItemAt } from './geoItems';
import { loadRegions } from './regions';

const read = (name: string) =>
  readFileSync(new URL(`../../../public/geo/${name}`, import.meta.url), 'utf8');

function stubGeoFetch() {
  vi.stubGlobal('fetch', async (url: string) => new Response(read(url.replace('/geo/', ''))));
}

describe('países', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('carrega países com nome em português e encontra pelo ponto', async () => {
    stubGeoFetch();
    const list = await loadCountries();

    expect(list.length).toBeGreaterThan(150);
    expect(findCountryAt(list, -47.9, -15.8)?.name).toBe('Brasil'); // Brasília
    expect(findCountryAt(list, 12.5, 41.9)?.name).toBe('Itália'); // Roma
    expect(findCountryAt(list, 177, 65)?.iso2).toBe('RU'); // perto do antimeridiano
    expect(findCountryAt(list, -30, 0)).toBeNull(); // Atlântico
  });
});

describe('estados do Brasil', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('carrega as 27 unidades federativas nos dois níveis de detalhe', async () => {
    stubGeoFetch();
    const regions = await loadRegions('BR');

    expect(regions).toHaveLength(27);
    const sp = regions.find((r) => r.id === 'BR-SP')!;
    expect(sp.name).toBe('São Paulo');
    expect(sp.code).toBe('SP');
    expect(sp.featureDetailed).not.toBe(sp.feature);

    expect(findItemAt(regions, -46.63, -23.55)?.id).toBe('BR-SP'); // cidade de São Paulo
    expect(findItemAt(regions, -43.2, -22.9)?.id).toBe('BR-RJ'); // Rio de Janeiro
    expect(findItemAt(regions, -47.9, -15.8)?.id).toBe('BR-DF'); // Brasília
  });

  it('não tem estados para países sem fonte', async () => {
    expect(await loadRegions('JP')).toEqual([]);
  });
});

describe('regiões de outros países', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('Inglaterra em 9 regiões e as outras nações do Reino Unido inteiras', async () => {
    stubGeoFetch();
    const gb = await loadRegions('GB');
    expect(gb).toHaveLength(12);
    expect(findItemAt(gb, -0.12, 51.5)?.name).toBe('Londres');
    expect(findItemAt(gb, -2.24, 53.48)?.name).toBe('Noroeste da Inglaterra'); // Manchester
    expect(findItemAt(gb, -4.25, 55.86)?.name).toBe('Escócia'); // Glasgow
    expect(findItemAt(gb, -3.18, 51.48)?.name).toBe('País de Gales'); // Cardiff
    expect(findItemAt(gb, -5.93, 54.6)?.name).toBe('Irlanda do Norte'); // Belfast
  });

  it('ligas da Europa e países da Libertadores', async () => {
    stubGeoFetch();
    expect(findItemAt(await loadRegions('ES'), -3.7, 40.42)?.name).toBe('Comunidade de Madri');
    expect(findItemAt(await loadRegions('IT'), 9.19, 45.46)?.name).toBe('Lombardia'); // Milão
    expect(findItemAt(await loadRegions('DE'), 11.58, 48.14)?.name).toBe('Baviera'); // Munique
    expect(findItemAt(await loadRegions('FR'), 5.37, 43.3)?.code).toBe('PAC'); // Marselha
    expect(findItemAt(await loadRegions('AR'), -58.38, -34.6)?.name).toBe('Cidade de Buenos Aires');
    expect(findItemAt(await loadRegions('UY'), -56.17, -34.9)?.name).toBe('Montevidéu');
  });
});
