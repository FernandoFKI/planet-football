/**
 * Gera src/integrations/geo/data/world-cities.json a partir do GeoNames
 * (cities1000: lugares com 1.000 habitantes ou mais; licença CC BY 4.0,
 * https://www.geonames.org). Dá coordenada e fuso às cidades fora do Brasil.
 *
 *   npm run geo:cities -w @pf/api            (padrão: os 18 países de DEFAULT_COUNTRIES)
 *   npm run geo:cities -w @pf/api -- --countries GB,ES --min-pop 1000
 *
 * Liga nova de outro país: acrescente o país na lista e rode de novo (sem a opção,
 * vale DEFAULT_COUNTRIES, os países já usados).
 *
 * O arquivo do GeoNames (~10 MB) fica em .cache/geonames (não versionado) e só é
 * baixado de novo se for apagado. Não gasta cota da API-Football.
 *
 * Cada cidade ganha a região (estado, comunidade autônoma, região inglesa…) em que
 * fica, pelo contorno do Natural Earth em apps/web/public/geo/<país>-regions-medium
 * (o mesmo do globo). Para só refazer isso, sem baixar nada:
 *   npm run geo:cities -w @pf/api -- --regions-only
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { geoContains, geoDistance } from 'd3-geo';
import { feature } from 'topojson-client';

const URL_CITIES = 'https://download.geonames.org/export/dump/cities1000.zip';
/** Países com liga importada fora do Brasil (o Brasil usa a base de municípios). */
const DEFAULT_COUNTRIES = [
  // Premier League, La Liga, Serie A, Bundesliga, Ligue 1 (o Monaco joga nela)
  ...['GB', 'ES', 'IT', 'DE', 'FR', 'MC'],
  // Libertadores
  ...['AR', 'UY', 'CL', 'CO', 'PE', 'EC', 'PY', 'BO', 'VE'],
  // Mundo — fase 2: MLS (Estados Unidos e Canadá) e Saudi Pro League
  ...['US', 'CA', 'SA'],
];
const OUT = join(process.cwd(), 'src', 'integrations', 'geo', 'data', 'world-cities.json');
const GEO = join(process.cwd(), '..', 'web', 'public', 'geo');

type Row = [string, string, string, string, string, number, number, string, number, string?];

/**
 * Região de cada cidade (10ª coluna, id da feição, ex.: "GB-NW"). Ponto fora de
 * todos os contornos (litoral simplificado, ilhas pequenas): a região mais próxima
 * entre as que contêm algum ponto a até ~5 km; senão, a de centro mais próximo.
 */
function assignRegions(rows: Row[]) {
  const byCountry = new Map<string, { id: string; f: GeoJSON.Feature; c: [number, number] }[]>();
  const regionsOf = (iso2: string) => {
    if (byCountry.has(iso2)) return byCountry.get(iso2)!;
    const file = join(GEO, `${iso2.toLowerCase()}-regions-medium.topojson`);
    let list: { id: string; f: GeoJSON.Feature; c: [number, number] }[] = [];
    if (existsSync(file)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const topo: any = JSON.parse(readFileSync(file, 'utf8'));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      list = (feature(topo, topo.objects.regions) as any).features.map((f: GeoJSON.Feature) => ({
        id: String(f.id),
        f,
        c: centerOf(f),
      }));
    }
    byCountry.set(iso2, list);
    return list;
  };
  let near = 0;
  for (const row of rows) {
    const regions = regionsOf(row[2]);
    if (!regions.length) {
      row.length = 9;
      continue;
    }
    const p: [number, number] = [row[6], row[5]];
    let hit = regions.find((r) => geoContains(r.f, p));
    if (!hit) {
      near++;
      const d = 0.05; // ~5 km
      const around: [number, number][] = [
        [p[0] + d, p[1]],
        [p[0] - d, p[1]],
        [p[0], p[1] + d],
        [p[0], p[1] - d],
      ];
      hit =
        regions.find((r) => around.some((q) => geoContains(r.f, q))) ??
        regions.reduce((best, r) => (geoDistance(r.c, p) < geoDistance(best.c, p) ? r : best));
    }
    row[9] = hit.id;
  }
  return near;
}

/** Centro aproximado (média dos vértices) só para desempatar pontos fora do mapa. */
function centerOf(f: GeoJSON.Feature): [number, number] {
  const pts: number[][] = [];
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') pts.push(c as number[]);
    else if (Array.isArray(c)) c.forEach(walk);
  };
  walk((f.geometry as GeoJSON.Polygon).coordinates);
  const sum = pts.reduce((a, q) => [a[0] + q[0], a[1] + q[1]], [0, 0]);
  return [sum[0] / pts.length, sum[1] / pts.length];
}

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  if (process.argv.includes('--regions-only')) {
    const rows = JSON.parse(readFileSync(OUT, 'utf8')) as Row[];
    const near = assignRegions(rows);
    writeFileSync(OUT, JSON.stringify(rows));
    console.log(
      `✔ world-cities.json: regiões refeitas (${rows.length} cidades, ${near} pelo vizinho)`,
    );
    return;
  }
  const wanted = new Set((arg('countries')?.split(',') ?? DEFAULT_COUNTRIES).map((c) => c.trim()));
  const minPopulation = Number(arg('min-pop') ?? 1000);
  const cacheDir = join(process.cwd(), '.cache', 'geonames');
  const zipPath = join(cacheDir, 'cities1000.zip');
  if (!existsSync(zipPath)) {
    console.log('Baixando cities1000.zip do GeoNames…');
    const res = await fetch(URL_CITIES);
    if (!res.ok) throw new Error(`GeoNames respondeu ${res.status}. Tente de novo mais tarde.`);
    mkdirSync(cacheDir, { recursive: true });
    writeFileSync(zipPath, Buffer.from(await res.arrayBuffer()));
  }
  const files = unzipSync(readFileSync(zipPath), { filter: (f) => f.name === 'cities1000.txt' });
  const text = strFromU8(files['cities1000.txt']);

  // colunas do GeoNames: id, nome, nome ascii, nomes alternativos, lat, lng, classe,
  // código, país, cc2, admin1, admin2, admin3, admin4, população, elevação, dem, fuso, data
  const rows: Row[] = [];
  for (const line of text.split('\n')) {
    const c = line.split('\t');
    if (c.length < 18 || !wanted.has(c[8]) || (Number(c[14]) || 0) < minPopulation) continue;
    const round = (v: string) => Math.round(Number(v) * 1e4) / 1e4;
    // [nome, nome ascii, país, admin1, admin2, lat, lng, fuso, população]
    rows.push([
      c[1],
      c[2] === c[1] ? '' : c[2],
      c[8],
      c[10],
      c[11],
      round(c[4]),
      round(c[5]),
      c[17],
      Number(c[14]) || 0,
    ]);
  }
  rows.sort((a, b) => a[2].localeCompare(b[2]) || b[8] - a[8]);
  const near = assignRegions(rows);
  writeFileSync(OUT, JSON.stringify(rows));
  const per = [...wanted].map((c) => `${c} ${rows.filter((r) => r[2] === c).length}`).join(', ');
  console.log(
    `✔ world-cities.json: ${rows.length} cidades (${per}); ${near} com região pelo vizinho`,
  );
}

main().catch((e) => {
  console.error(`\n✘ ${e instanceof Error ? e.message : e}\n`);
  process.exitCode = 1;
});
