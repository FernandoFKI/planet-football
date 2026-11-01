/**
 * Gera src/integrations/geo/data/br-municipalities.json a partir da base aberta
 * kelvins/municipios-brasileiros (MIT): https://github.com/kelvins/municipios-brasileiros
 *
 * Uso: baixe municipios.csv e estados.csv para scripts/sources/ e rode
 *   npx tsx scripts/build-municipalities.ts
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(process.cwd(), 'scripts', 'sources');
const OUT = join(process.cwd(), 'src', 'integrations', 'geo', 'data');

const csv = (file: string) =>
  readFileSync(join(SRC, file), 'utf8')
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .map((l) => l.split(','));

const [, ...states] = csv('estados.csv');
const ufByCode = new Map(states.map(([code, uf, name]) => [code, { uf, name }]));

const [, ...rows] = csv('municipios.csv');
// [nome, UF, lat, lng, fuso, capital]
const out = rows.map(([, nome, lat, lng, capital, codigoUf, , , fuso]) => [
  nome,
  ufByCode.get(codigoUf)!.uf,
  Number(lat),
  Number(lng),
  fuso,
  capital === '1' ? 1 : 0,
]);

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'br-municipalities.json'), JSON.stringify(out));
writeFileSync(
  join(OUT, 'br-states.json'),
  JSON.stringify(states.map(([, uf, name]) => ({ uf, name }))),
);
console.log(`✔ ${out.length} municípios, ${states.length} estados`);
