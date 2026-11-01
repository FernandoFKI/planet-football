/**
 * Gera os dados de seed geográficos a partir dos mesmos TopoJSON do frontend,
 * para que banco e globo usem exatamente os mesmos códigos e centróides.
 *
 * Uso: npm run db:geo-seed -w @pf/api
 * Saída: src/db/seed/data/countries.json e br-regions.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { geoCentroid } from 'd3-geo';
import { feature } from 'topojson-client';
import countries from 'i18n-iso-countries';
import pt from 'i18n-iso-countries/langs/pt.json' with { type: 'json' };

countries.registerLocale(pt);

const GEO = join(process.cwd(), '..', 'web', 'public', 'geo');
const OUT = join(process.cwd(), 'src', 'db', 'seed', 'data');
const round = (n: number) => Math.round(n * 1e6) / 1e6;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const read = (file: string): any => JSON.parse(readFileSync(join(GEO, file), 'utf8'));

// ---------- países ----------
const world = read('countries-low.topojson');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const countryRows = (feature(world, world.objects.countries) as any).features.map((f: any) => {
  const numeric: string | null = f.id ? String(f.id) : null;
  const iso2 = numeric ? (countries.numericToAlpha2(numeric) ?? null) : null;
  const slug = String(f.properties.name)
    .normalize('NFD')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 6);
  const [lng, lat] = geoCentroid(f);
  return {
    iso2,
    // ISO alfa-2 quando existe; senão um código próprio estável (ex.: X-NCYPRU)
    code: iso2 ?? `X-${slug}`,
    name: (iso2 && countries.getName(iso2, 'pt')) || f.properties.name,
    geoKey: numeric ?? f.properties.name,
    centroidLat: round(lat),
    centroidLng: round(lng),
  };
});
writeFileSync(join(OUT, 'countries.json'), JSON.stringify(countryRows, null, 1) + '\n');
console.log(`✔ countries.json (${countryRows.length})`);

// ---------- estados do Brasil ----------
const br = read('br-states-low.topojson');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const regionRows = (feature(br, br.objects.regions) as any).features.map((f: any) => {
  const [lng, lat] = geoCentroid(f);
  return {
    countryIso2: 'BR',
    code: f.properties.code,
    name: f.properties.name,
    geoKey: String(f.id),
    centroidLat: round(lat),
    centroidLng: round(lng),
  };
});
writeFileSync(join(OUT, 'br-regions.json'), JSON.stringify(regionRows, null, 1) + '\n');
console.log(`✔ br-regions.json (${regionRows.length})`);
