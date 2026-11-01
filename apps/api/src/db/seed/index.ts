/**
 * Seeds (docs/DATABASE.md §7). Idempotente: pode rodar várias vezes.
 * Uso: npm run db:seed -w @pf/api
 */
import { readFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { closeDb, getDb, type Db } from '../client';
import * as t from '../schema';
import { fromValues } from '../upsert';
import { normalizeName } from '../../ingestion/location';
import { IngestionWriter } from '../../ingestion/writer';
import { normalizeSnapshot } from '../../integrations/providers/api-football/normalizer';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const readJson = (rel: string): any =>
  JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8'));

async function seedGeography(db: Db) {
  const countries = readJson('./data/countries.json');
  await db
    .insert(t.countries)
    .values(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      countries.map((c: any) => ({
        ...c,
        centroidLat: String(c.centroidLat),
        centroidLng: String(c.centroidLng),
      })),
    )
    .onDuplicateKeyUpdate({
      set: fromValues(t.countries, [
        'iso2',
        'name',
        'geoKey',
        'centroidLat',
        'centroidLng',
        'updatedAt',
      ]),
    });

  const [brazil] = await db
    .select()
    .from(t.countries)
    .where(sql`${t.countries.iso2} = 'BR'`);
  const regions = readJson('./data/br-regions.json');
  await db
    .insert(t.regions)
    .values(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      regions.map((r: any) => ({
        countryId: brazil.id,
        code: r.code,
        name: r.name,
        geoKey: r.geoKey,
        centroidLat: String(r.centroidLat),
        centroidLng: String(r.centroidLng),
      })),
    )
    .onDuplicateKeyUpdate({
      set: fromValues(t.regions, ['name', 'geoKey', 'centroidLat', 'centroidLng', 'updatedAt']),
    });

  // Capitais vêm da base de municípios; as demais cidades entram sob demanda na ingestão.
  const regionByCode = new Map(
    (await db.select().from(t.regions)).map((r) => [r.code, r.id] as const),
  );
  const municipalities: [string, string, number, number, string, number][] = readJson(
    '../../integrations/geo/data/br-municipalities.json',
  );
  const capitals = municipalities.filter((m) => m[5] === 1);
  await db
    .insert(t.cities)
    .values(
      capitals.map(([name, uf, lat, lng, timezone]) => ({
        regionId: regionByCode.get(uf)!,
        countryId: brazil.id,
        name,
        normalizedName: normalizeName(name),
        lat: String(lat),
        lng: String(lng),
        timezone,
      })),
    )
    .onDuplicateKeyUpdate({
      set: fromValues(t.cities, ['name', 'lat', 'lng', 'timezone', 'updatedAt']),
    });

  console.log(
    `✔ ${countries.length} países, ${regions.length} estados, ${capitals.length} capitais`,
  );
}

/**
 * Exemplo: a partida real da Fase 0 (Vasco 4 x 1 São Paulo), gravada pelo mesmo
 * caminho da ingestão, com eventos, estatísticas e escalações.
 */
async function seedSample(db: Db) {
  const fx = readJson('../../../test/fixtures/api-football/fixture-1180459.json').response[0];
  const writer = new IngestionWriter(db, 'api-football');
  // A partida não traz capacidade nem o estádio do clube; /teams traria.
  await writer.club({
    externalId: '133',
    name: fx.teams.home.name,
    code: 'VAS',
    logoUrl: fx.teams.home.logo,
    countryName: 'Brazil',
    venue: {
      externalId: String(fx.fixture.venue.id),
      name: fx.fixture.venue.name,
      city: fx.fixture.venue.city,
      capacity: 21_880,
    },
  });
  await writer.snapshot(normalizeSnapshot(fx));
  console.log('✔ exemplo: Vasco da Gama 4 x 1 São Paulo, com eventos, estatísticas e escalações');
  console.log('  Para a temporada inteira: npm run import:season -w @pf/api -- --season 2024');
}

async function main() {
  const db = getDb();
  await seedGeography(db);
  await seedSample(db);
}

main()
  .catch((e) => {
    console.error(`\n✘ ${e instanceof Error ? e.message : e}\n`);
    process.exitCode = 1;
  })
  .finally(closeDb);
