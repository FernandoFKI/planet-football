/**
 * Gera os dados de seed geográficos a partir dos mesmos TopoJSON do frontend,
 * para que banco e globo usem exatamente os mesmos códigos e centróides.
 *
 * Uso: npm run db:geo-seed -w @pf/api
 * Saída: src/db/seed/data/countries.json e regions.json (estados do Brasil e regiões
 * dos outros países com topojson em apps/web/public/geo)
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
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
// ---------- países pequenos demais para o mapa 1:110m ----------
// Clubes deles jogam ligas importadas (o Monaco joga a Ligue 1). Ficam no banco
// para o clube ter país; no globo, o alfinete aparece sem o contorno do país.
const EXTRA_COUNTRIES = [{ iso2: 'MC', name: 'Mônaco', centroidLat: 43.7384, centroidLng: 7.4246 }];
for (const extra of EXTRA_COUNTRIES) {
  if (countryRows.some((c: { iso2: string | null }) => c.iso2 === extra.iso2)) continue;
  countryRows.push({
    iso2: extra.iso2,
    code: extra.iso2,
    name: extra.name,
    geoKey: `X-${extra.iso2}`,
    centroidLat: extra.centroidLat,
    centroidLng: extra.centroidLng,
  });
}
writeFileSync(join(OUT, 'countries.json'), JSON.stringify(countryRows, null, 1) + '\n');
console.log(`✔ countries.json (${countryRows.length})`);

// ---------- estados e regiões (Natural Earth admin-1) ----------
// O Brasil em br-states-low; os demais em <país>-regions-low (scripts do @pf/web).
const regionFiles = [
  ['BR', 'br-states-low.topojson'],
  ...readdirSync(GEO)
    .map((f) => /^([a-z]{2})-regions-low\.topojson$/.exec(f))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => [m[1].toUpperCase(), m[0]]),
].sort(([a], [b]) => a.localeCompare(b));

type RegionFeature = { id: string; properties: { code: string; name: string } };
const regionRows = regionFiles.flatMap(([iso2, file]) => {
  const topo = read(file);
  const features = (feature(topo, topo.objects.regions) as unknown as { features: RegionFeature[] })
    .features;
  return features
    .map((f) => {
      const [lng, lat] = geoCentroid(f as unknown as GeoJSON.Feature);
      return {
        countryIso2: iso2,
        code: f.properties.code,
        name: f.properties.name,
        geoKey: String(f.id),
        centroidLat: round(lat),
        centroidLng: round(lng),
      };
    })
    .sort((a, b) => a.geoKey.localeCompare(b.geoKey));
});
writeFileSync(join(OUT, 'regions.json'), JSON.stringify(regionRows, null, 1) + '\n');
const perCountry = regionFiles
  .map(([iso2]) => `${iso2} ${regionRows.filter((r) => r.countryIso2 === iso2).length}`)
  .join(', ');
console.log(`✔ regions.json (${regionRows.length}: ${perCountry})`);
