/**
 * Gera os TopoJSON das regiões (admin-1) dos países com liga importada, a partir
 * do Natural Earth (domínio público). O Brasil continua no build-br-states.mjs.
 *
 * 1. Baixe ne_10m_admin_1_states_provinces.geojson (~40 MB) em
 *    https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
 * 2. Rode: npm run geo:regions -w @pf/web -- caminho/do/arquivo.geojson [GB,ES,...]
 *
 * Saída: public/geo/<país>-regions-low.topojson e -medium.topojson (ex.: gb-regions-low).
 * Depois rode `npm run db:geo-seed -w @pf/api` para o banco usar os mesmos códigos.
 *
 * Agrupamentos (o Natural Earth traz unidades menores em alguns países):
 * - Reino Unido: Inglaterra nas 9 regiões; Escócia, País de Gales e Irlanda do Norte inteiros.
 * - Espanha: comunidades autônomas (as províncias são juntadas).
 * - Itália: regiões (as províncias são juntadas).
 * - França: regiões (os departamentos são juntados), sem os territórios ultramarinos.
 * - Alemanha e América do Sul: a própria unidade de 1º nível (estado, província, departamento).
 * - Estados Unidos: 50 estados e o Distrito de Colúmbia (MLS); Canadá: 10 províncias e
 *   3 territórios (clubes canadenses da MLS); Arábia Saudita: 13 províncias (Saudi Pro League).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { geoArea } from 'd3-geo';
import { topology } from 'topojson-server';
import { presimplify, quantile, simplify } from 'topojson-simplify';
import { feature, merge, quantize } from 'topojson-client';

const input = process.argv[2];
if (!input) {
  console.error('Informe o caminho do ne_10m_admin_1_states_provinces.geojson');
  process.exit(1);
}

// ---------- agrupamentos ----------

/** Regiões da Inglaterra (o Natural Earth chama "East of England" de "East"). */
const ENGLAND = {
  'North East': ['NE', 'Nordeste da Inglaterra'],
  'North West': ['NW', 'Noroeste da Inglaterra'],
  'Yorkshire and the Humber': ['YH', 'Yorkshire e Humber'],
  'East Midlands': ['EM', 'Midlands Orientais'],
  'West Midlands': ['WM', 'Midlands Ocidentais'],
  East: ['EE', 'Leste da Inglaterra'],
  'Greater London': ['LO', 'Londres'],
  'South East': ['SE', 'Sudeste da Inglaterra'],
  'South West': ['SW', 'Sudoeste da Inglaterra'],
};
/** As outras nações do Reino Unido ficam inteiras, com o código ISO 3166-2 delas. */
const UK_NATIONS = {
  Scotland: ['SCT', 'Escócia'],
  Wales: ['WLS', 'País de Gales'],
  'Northern Ireland': ['NIR', 'Irlanda do Norte'],
};

/** Comunidades autônomas da Espanha, pelo campo `region` do Natural Earth. */
const SPAIN = {
  Andalucía: ['AN', 'Andaluzia'],
  Aragón: ['AR', 'Aragão'],
  Asturias: ['AS', 'Astúrias'],
  'Islas Baleares': ['IB', 'Ilhas Baleares'],
  'Canary Is.': ['CN', 'Canárias'],
  Cantabria: ['CB', 'Cantábria'],
  'Castilla y León': ['CL', 'Castela e Leão'],
  'Castilla-La Mancha': ['CM', 'Castela-La Mancha'],
  Cataluña: ['CT', 'Catalunha'],
  Extremadura: ['EX', 'Estremadura'],
  Galicia: ['GA', 'Galiza'],
  'La Rioja': ['RI', 'La Rioja'],
  Madrid: ['MD', 'Comunidade de Madri'],
  Murcia: ['MC', 'Região de Múrcia'],
  'Foral de Navarra': ['NC', 'Navarra'],
  'País Vasco': ['PV', 'País Basco'],
  Valenciana: ['VC', 'Comunidade Valenciana'],
  Ceuta: ['CE', 'Ceuta'],
  Melilla: ['ML', 'Melilla'],
};

/** Regiões da Itália, pelo `region_cod` (que já é o ISO 3166-2, ex.: IT-25). */
const ITALY = {
  'IT-21': ['PIE', 'Piemonte'],
  'IT-23': ['VDA', 'Vale de Aosta'],
  'IT-25': ['LOM', 'Lombardia'],
  'IT-32': ['TAA', 'Trentino-Alto Ádige'],
  'IT-34': ['VEN', 'Vêneto'],
  'IT-36': ['FVG', 'Friul-Veneza Júlia'],
  'IT-42': ['LIG', 'Ligúria'],
  'IT-45': ['EMR', 'Emília-Romanha'],
  'IT-52': ['TOS', 'Toscana'],
  'IT-55': ['UMB', 'Úmbria'],
  'IT-57': ['MAR', 'Marcas'],
  'IT-62': ['LAZ', 'Lácio'],
  'IT-65': ['ABR', 'Abruzzo'],
  'IT-67': ['MOL', 'Molise'],
  'IT-72': ['CAM', 'Campânia'],
  'IT-75': ['PUG', 'Apúlia'],
  'IT-77': ['BAS', 'Basilicata'],
  'IT-78': ['CAL', 'Calábria'],
  'IT-82': ['SIC', 'Sicília'],
  'IT-88': ['SAR', 'Sardenha'],
};

/** Regiões metropolitanas da França: [código, nome, ISO 3166-2]. */
const FRANCE = {
  'FR-ARA': ['ARA', 'Auvérnia-Ródano-Alpes'],
  'FR-BFC': ['BFC', 'Borgonha-Franco-Condado'],
  'FR-BRE': ['BRE', 'Bretanha'],
  'FR-CVL': ['CVL', 'Centro-Vale do Loire'],
  'FR-COR': ['COR', 'Córsega', 'FR-20R'],
  'FR-GES': ['GES', 'Grande Leste'],
  'FR-HDF': ['HDF', 'Altos da França'],
  'FR-IDF': ['IDF', 'Île-de-France'],
  'FR-NOR': ['NOR', 'Normandia'],
  'FR-NAQ': ['NAQ', 'Nova Aquitânia'],
  'FR-OCC': ['OCC', 'Occitânia'],
  'FR-PDL': ['PDL', 'Países do Loire'],
  'FR-PAC': ['PAC', "Provença-Alpes-Costa d'Azur"],
};

const GERMANY = {
  'DE-BW': 'Baden-Württemberg',
  'DE-BY': 'Baviera',
  'DE-BE': 'Berlim',
  'DE-BB': 'Brandemburgo',
  'DE-HB': 'Bremen',
  'DE-HH': 'Hamburgo',
  'DE-HE': 'Hesse',
  'DE-MV': 'Mecklemburgo-Pomerânia Ocidental',
  'DE-NI': 'Baixa Saxônia',
  'DE-NW': 'Renânia do Norte-Vestfália',
  'DE-RP': 'Renânia-Palatinado',
  'DE-SL': 'Sarre',
  'DE-SN': 'Saxônia',
  'DE-ST': 'Saxônia-Anhalt',
  'DE-SH': 'Schleswig-Holstein',
  'DE-TH': 'Turíngia',
};

/**
 * América do Sul: o nome local do Natural Earth, com estas correções (nome
 * consagrado em português, acentos que faltam, códigos ISO repetidos na fonte).
 */
const SOUTH_AMERICA_FIX = {
  'AR-B': { name: 'Província de Buenos Aires' },
  'AR-C': { name: 'Cidade de Buenos Aires' },
  'AR-F': { name: 'La Rioja' },
  'AR-V': { name: 'Terra do Fogo' },
  'AR-X': { name: 'Córdoba' },
  'UY-MO': { name: 'Montevidéu' },
  'PY-ASU': { name: 'Assunção' },
  'CL-RM': { name: 'Região Metropolitana de Santiago' },
  'EC-U': { name: 'Sucumbíos' },
  'EC-M': { name: 'Manabí' },
  'EC-B': { name: 'Bolívar' },
  'EC-R': { name: 'Los Ríos' },
  'VE-X': { name: 'La Guaira' },
};
/** Duas unidades com o mesmo código ISO na fonte: a capital ganha o código dela. */
const SOUTH_AMERICA_ID = (p) => {
  if (p.iso_3166_2 === 'CO-CUN' && p.name === 'Bogota') return ['CO-DC', 'Bogotá'];
  if (p.iso_3166_2 === 'PE-LIM' && p.name === 'Lima Province')
    return ['PE-LMA', 'Lima Metropolitana'];
  return null;
};

/** Estados Unidos: nome em português onde há um consagrado (o resto fica como no original). */
const USA_PT = {
  'US-CA': 'Califórnia',
  'US-DC': 'Distrito de Colúmbia',
  'US-FL': 'Flórida',
  'US-GA': 'Geórgia',
  'US-HI': 'Havaí',
  'US-LA': 'Luisiana',
  'US-NM': 'Novo México',
  'US-NY': 'Nova York',
  'US-NJ': 'Nova Jersey',
  'US-NH': 'Nova Hampshire',
  'US-NC': 'Carolina do Norte',
  'US-SC': 'Carolina do Sul',
  'US-ND': 'Dakota do Norte',
  'US-SD': 'Dakota do Sul',
  'US-PA': 'Pensilvânia',
  'US-VA': 'Virgínia',
  'US-WV': 'Virgínia Ocidental',
  'US-MO': 'Missúri',
  'US-OR': 'Oregon',
  'US-TN': 'Tennessee',
};
const CANADA_PT = {
  'CA-BC': 'Colúmbia Britânica',
  'CA-QC': 'Quebec',
  'CA-NB': 'Nova Brunswick',
  'CA-NS': 'Nova Escócia',
  'CA-NL': 'Terra Nova e Labrador',
  'CA-NT': 'Territórios do Noroeste',
  'CA-PE': 'Ilha do Príncipe Eduardo',
};
/** Províncias da Arábia Saudita, pelo ISO 3166-2 (nomes em português). */
const SAUDI = {
  'SA-01': 'Riad',
  'SA-02': 'Meca',
  'SA-03': 'Medina',
  'SA-04': 'Província Oriental',
  'SA-05': 'Qassim',
  'SA-06': 'Hail',
  'SA-07': 'Tabuk',
  'SA-08': 'Fronteira Norte',
  'SA-09': 'Jazã',
  'SA-10': 'Najrã',
  'SA-11': 'Baha',
  'SA-12': 'Jawf',
  'SA-14': 'Asir',
};

/** Cada função devolve [id, código, nome] da região de uma unidade (ou null para descartar). */
const GROUPS = {
  GB: (p) => {
    if (p.geonunit === 'England') {
      const r = ENGLAND[p.region];
      return r ? [`GB-${r[0]}`, r[0], r[1]] : undefined;
    }
    const n = UK_NATIONS[p.geonunit];
    return n ? [`GB-${n[0]}`, n[0], n[1]] : undefined;
  },
  ES: (p) => {
    // Ceuta e Melilla vêm com o mesmo region_cod: o nome separa as duas
    const r = SPAIN[p.region];
    return r ? [`ES-${r[0]}`, r[0], r[1]] : undefined;
  },
  IT: (p) => {
    const r = ITALY[p.region_cod];
    return r ? [p.region_cod, r[0], r[1]] : undefined;
  },
  FR: (p) => {
    const cod = String(p.region_cod ?? '').trim();
    if (!FRANCE[cod]) return null; // ultramar: fora do mapa da Ligue 1
    const [code, name, iso] = FRANCE[cod];
    return [iso ?? cod, code, name];
  },
  DE: (p) =>
    GERMANY[p.iso_3166_2]
      ? [p.iso_3166_2, p.iso_3166_2.slice(3), GERMANY[p.iso_3166_2]]
      : undefined,
};
GROUPS.US = (p) =>
  /^US-[A-Z]{2}$/.test(p.iso_3166_2)
    ? [p.iso_3166_2, p.iso_3166_2.slice(3), USA_PT[p.iso_3166_2] ?? p.name]
    : undefined;
GROUPS.CA = (p) =>
  /^CA-[A-Z]{2}$/.test(p.iso_3166_2)
    ? [p.iso_3166_2, p.iso_3166_2.slice(3), CANADA_PT[p.iso_3166_2] ?? p.name]
    : undefined;
GROUPS.SA = (p) =>
  SAUDI[p.iso_3166_2] ? [p.iso_3166_2, p.iso_3166_2.slice(3), SAUDI[p.iso_3166_2]] : undefined;
const SOUTH_AMERICA = ['AR', 'UY', 'CL', 'CO', 'PE', 'EC', 'PY', 'BO', 'VE'];
for (const iso2 of SOUTH_AMERICA) {
  GROUPS[iso2] = (p) => {
    if (/~/.test(p.iso_3166_2) || !p.name) return null; // ilhotas sem código
    const special = SOUTH_AMERICA_ID(p);
    const id = special?.[0] ?? p.iso_3166_2;
    const name = special?.[1] ?? SOUTH_AMERICA_FIX[id]?.name ?? p.name;
    return [id, id.split('-')[1], name];
  };
}

/** Quantas regiões cada país deve ter (confere o agrupamento). */
const EXPECTED = {
  GB: 12,
  ES: 19,
  IT: 20,
  FR: 13,
  DE: 16,
  AR: 24,
  UY: 19,
  CL: 16,
  CO: 33,
  PE: 26,
  EC: 24,
  PY: 18,
  BO: 9,
  VE: 25,
  US: 51,
  CA: 13,
  SA: 13,
};

// ---------- geometria ----------

/** Quantil da simplificação [baixo, médio] por país (padrão 0,12 e 0,45). */
const LOD_QUANTILES = { CA: [0.035, 0.14] };

/** ~2.000 km² em esferorradianos. */
const SMALL_AREA = 5e-5;

/** O d3-geo espera anéis no sentido horário; inverte quando vier ao contrário. */
function rewind(f) {
  if (geoArea(f) > 2 * Math.PI) {
    const g = f.geometry;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    for (const poly of polys) for (const ring of poly) ring.reverse();
  }
  return f;
}

const source = JSON.parse(readFileSync(input, 'utf8'));
const wanted = (process.argv[3]?.split(',') ?? Object.keys(GROUPS)).map((c) =>
  c.trim().toUpperCase(),
);

for (const iso2 of wanted) {
  const group = GROUPS[iso2];
  if (!group) throw new Error(`País sem agrupamento definido: ${iso2}`);
  const units = source.features.filter((f) => f.properties.iso_a2 === iso2);
  const byRegion = new Map();
  const unknown = [];
  for (const f of units) {
    const r = group(f.properties);
    if (r === null) continue;
    if (!r) {
      unknown.push(f.properties.name);
      continue;
    }
    const [id, code, name] = r;
    if (!byRegion.has(id)) byRegion.set(id, { code, name, units: [] });
    byRegion
      .get(id)
      .units.push(
        rewind({ type: 'Feature', properties: {}, geometry: structuredClone(f.geometry) }),
      );
  }
  if (unknown.length) throw new Error(`${iso2}: unidades sem região: ${unknown.join(', ')}`);
  if (byRegion.size !== EXPECTED[iso2])
    throw new Error(`${iso2}: esperava ${EXPECTED[iso2]} regiões, vieram ${byRegion.size}`);

  // junta as unidades de cada região pelos arcos em comum (sem costuras internas)
  const all = [...byRegion.entries()].flatMap(([id, r]) =>
    r.units.map((u) => ({ ...u, properties: { region: id } })),
  );
  const unitsTopo = topology({ units: { type: 'FeatureCollection', features: all } }, 1e6);
  const regions = [...byRegion.entries()].map(([id, r]) => {
    const geoms = unitsTopo.objects.units.geometries.filter((g) => g.properties.region === id);
    return rewind({
      type: 'Feature',
      id,
      properties: { code: r.code, name: r.name },
      geometry: merge(unitsTopo, geoms),
    });
  });

  const base = presimplify(
    topology({ regions: { type: 'FeatureCollection', features: regions } }, 1e5),
  );
  // regiões pequenas (Ceuta, Melilla, Berlim, Londres, Assunção...) não são
  // simplificadas: sumiriam no nível baixo
  const small = new Set(regions.filter((f) => geoArea(f) < SMALL_AREA).map((f) => f.id));
  const arcIds = (arcs) => (Array.isArray(arcs) ? arcs.flatMap(arcIds) : [arcs < 0 ? ~arcs : arcs]);
  for (const g of base.objects.regions.geometries)
    if (small.has(g.id))
      for (const i of arcIds(g.arcs)) for (const point of base.arcs[i]) point[2] = Infinity;
  // o Canadá tem milhares de ilhas no Ártico: simplifica mais para não pesar
  const [qLow, qMedium] = LOD_QUANTILES[iso2] ?? [0.12, 0.45];
  for (const [lod, q] of [
    ['low', qLow],
    ['medium', qMedium],
  ]) {
    const out = quantize(simplify(base, quantile(base, q)), 1e5);
    // confere: toda região continua com área depois de simplificar
    for (const f of feature(out, out.objects.regions).features)
      if (!(geoArea(f) > 0)) throw new Error(`${iso2}: ${f.id} sumiu ao simplificar (${lod})`);
    const name = `${iso2.toLowerCase()}-regions-${lod}.topojson`;
    writeFileSync(new URL(`../public/geo/${name}`, import.meta.url), JSON.stringify(out));
    console.log(
      `✔ ${name}  ${byRegion.size} regiões, ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`,
    );
  }
}
