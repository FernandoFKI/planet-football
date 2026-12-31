import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { geoContains } from 'd3-geo';
import { feature } from 'topojson-client';
import { findWorldCity } from '../src/integrations/geo/worldCities';

type RegionRow = { countryIso2: string; code: string; name: string; geoKey: string };
const regions: RegionRow[] = JSON.parse(
  readFileSync(new URL('../src/db/seed/data/regions.json', import.meta.url), 'utf8'),
);
const GEO = new URL('../../web/public/geo/', import.meta.url);

describe('regiões dos países (Natural Earth admin-1)', () => {
  it('Inglaterra nas 9 regiões; Escócia, País de Gales e Irlanda do Norte inteiros', () => {
    const gb = regions.filter((r) => r.countryIso2 === 'GB').map((r) => r.geoKey);
    expect(gb.sort()).toEqual(
      [
        'GB-EE',
        'GB-EM',
        'GB-LO',
        'GB-NE',
        'GB-NIR',
        'GB-NW',
        'GB-SCT',
        'GB-SE',
        'GB-SW',
        'GB-WLS',
        'GB-WM',
        'GB-YH',
      ].sort(),
    );
  });

  it('cada país das ligas tem o número oficial de divisões', () => {
    const count = (iso2: string) => regions.filter((r) => r.countryIso2 === iso2).length;
    // comunidades autônomas (17 + Ceuta e Melilla), regiões, estados, regiões metropolitanas
    expect([count('ES'), count('IT'), count('DE'), count('FR')]).toEqual([19, 20, 16, 13]);
    // Libertadores
    expect(count('AR')).toBe(24);
    expect(count('BR')).toBe(27);
    expect(count('UY')).toBe(19);
    // Mundo — fase 2: 50 estados e o Distrito de Colúmbia; 10 províncias e 3 territórios; 13 províncias
    expect([count('US'), count('CA'), count('SA')]).toEqual([51, 13, 13]);
  });

  it('ids únicos no formato da URL (/region/XX-YYY) e códigos únicos por país', () => {
    const ids = regions.map((r) => r.geoKey);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[A-Z]{2}-[A-Z0-9]{1,3}$/);
    const codes = regions.map((r) => `${r.countryIso2}|${r.code}`);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('seed e globo usam os mesmos arquivos e códigos', () => {
    const files = readdirSync(GEO).filter((f) => /-regions-low\.topojson$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(17);
    for (const file of files) {
      const iso2 = file.slice(0, 2).toUpperCase();
      const topo = JSON.parse(readFileSync(new URL(file, GEO), 'utf8'));
      const ids = topo.objects.regions.geometries.map((g: { id: string }) => g.id).sort();
      expect(ids).toEqual(
        regions
          .filter((r) => r.countryIso2 === iso2)
          .map((r) => r.geoKey)
          .sort(),
      );
    }
  });
});

describe('contornos novos (MLS e Saudi Pro League)', () => {
  const regionAt = (iso2: string, lng: number, lat: number) => {
    const topo = JSON.parse(
      readFileSync(new URL(`${iso2.toLowerCase()}-regions-medium.topojson`, GEO), 'utf8'),
    );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fc = feature(topo, topo.objects.regions) as any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return fc.features.find((f: any) => geoContains(f, [lng, lat]))?.id ?? null;
  };
  it('cidades conhecidas caem no estado ou província certos', () => {
    expect(regionAt('US', -84.39, 33.75)).toBe('US-GA'); // Atlanta
    expect(regionAt('US', -118.24, 34.05)).toBe('US-CA'); // Los Angeles
    expect(regionAt('US', -77.04, 38.9)).toBe('US-DC'); // Washington
    expect(regionAt('CA', -79.38, 43.65)).toBe('CA-ON'); // Toronto
    expect(regionAt('CA', -73.57, 45.5)).toBe('CA-QC'); // Montreal
    expect(regionAt('CA', -123.12, 49.28)).toBe('CA-BC'); // Vancouver
    expect(regionAt('SA', 46.72, 24.69)).toBe('SA-01'); // Riad
    expect(regionAt('SA', 39.17, 21.54)).toBe('SA-02'); // Jidá (província de Meca)
  });
});

describe('cidade → região', () => {
  it('as cidades da Premier League caem na região certa', () => {
    const at = (city: string) => findWorldCity(city, 'GB')?.region;
    expect(at('London')).toBe('GB-LO');
    expect(at('Manchester')).toBe('GB-NW');
    expect(at('Liverpool')).toBe('GB-NW');
    expect(at('Newcastle upon Tyne')).toBe('GB-NE');
    expect(at('Birmingham')).toBe('GB-WM');
    expect(at('Falmer')).toBe('GB-SE'); // apelido para Brighton
    expect(at('Glasgow')).toBe('GB-SCT');
    expect(at('Cardiff')).toBe('GB-WLS');
  });
});
