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
    expect(await loadRegions('AR')).toEqual([]);
  });
});
