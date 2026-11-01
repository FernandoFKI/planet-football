/**
 * Gera os TopoJSON dos estados do Brasil a partir do Natural Earth (domínio público).
 *
 * 1. Baixe ne_10m_admin_1_states_provinces.geojson em
 *    https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
 * 2. Rode: npm run geo:br-states -w @pf/web -- caminho/para/o/arquivo.geojson
 *
 * Saída: public/geo/br-states-low.topojson e public/geo/br-states-medium.topojson
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { geoArea } from 'd3-geo';
import { topology } from 'topojson-server';
import { presimplify, quantile, simplify } from 'topojson-simplify';
import { quantize } from 'topojson-client';

const input = process.argv[2];
if (!input) {
  console.error('Informe o caminho do ne_10m_admin_1_states_provinces.geojson');
  process.exit(1);
}

const source = JSON.parse(readFileSync(input, 'utf8'));

/** O d3-geo espera anéis no sentido horário; inverte quando vier ao contrário. */
function rewind(feature) {
  if (geoArea(feature) > 2 * Math.PI) {
    const g = feature.geometry;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    for (const poly of polys) for (const ring of poly) ring.reverse();
  }
  return feature;
}

const states = source.features
  .filter((f) => f.properties.iso_a2 === 'BR')
  .map((f) =>
    rewind({
      type: 'Feature',
      id: f.properties.iso_3166_2, // ex.: BR-SP
      properties: { code: f.properties.postal, name: f.properties.name },
      geometry: f.geometry,
    }),
  );

if (states.length !== 27)
  throw new Error(`Esperava 27 unidades federativas, vieram ${states.length}`);

const base = presimplify(
  topology({ regions: { type: 'FeatureCollection', features: states } }, 1e5),
);

// quantile(p): quanto MAIOR o p, MAIS pontos são mantidos.
for (const [name, q] of [
  ['low', 0.12],
  ['medium', 0.45],
]) {
  const out = quantize(simplify(base, quantile(base, q)), 1e5);
  const path = new URL(`../public/geo/br-states-${name}.topojson`, import.meta.url);
  writeFileSync(path, JSON.stringify(out));
  console.log(`✔ br-states-${name}.topojson  ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`);
}
