/**
 * Dá região às cidades de fora do Brasil que entraram no banco antes das regiões
 * (etapa "Mundo" c): Londres → Londres, Manchester → Noroeste da Inglaterra,
 * Glasgow → Escócia. Não chama a API-Football e só preenche `region_id` vazio.
 *
 *   npm run geo:assign-regions -w @pf/api            (grava)
 *   npm run geo:assign-regions -w @pf/api -- --dry   (só mostra)
 *
 * Antes: `npm run db:seed -w @pf/api` (cria as regiões novas no banco).
 */
import { and, eq, isNull, ne } from 'drizzle-orm';
import { closeDb, getDb } from '../src/db/client';
import * as t from '../src/db/schema';
import { findWorldCity } from '../src/integrations/geo/worldCities';

async function main() {
  const dry = process.argv.includes('--dry');
  const db = getDb();
  const regions = new Map(
    (await db.select({ id: t.regions.id, geoKey: t.regions.geoKey }).from(t.regions)).map(
      (r) => [r.geoKey, r.id] as const,
    ),
  );
  const rows = await db
    .select({ id: t.cities.id, name: t.cities.name, iso2: t.countries.iso2 })
    .from(t.cities)
    .innerJoin(t.countries, eq(t.countries.id, t.cities.countryId))
    .where(and(isNull(t.cities.regionId), ne(t.countries.iso2, 'BR')));

  let done = 0;
  const missing: string[] = [];
  for (const c of rows) {
    const w = c.iso2 ? findWorldCity(c.name, c.iso2) : null;
    const regionId = w?.region ? regions.get(w.region) : undefined;
    if (!regionId) {
      missing.push(`${c.name} (${c.iso2})`);
      continue;
    }
    console.log(`  ${c.name} → ${w!.region}`);
    if (!dry) {
      try {
        await db.update(t.cities).set({ regionId }).where(eq(t.cities.id, c.id));
      } catch {
        // já existe uma cidade com esse nome nessa região: fica como está
        missing.push(`${c.name} (${c.iso2}, repetida na região)`);
        continue;
      }
    }
    done++;
  }
  console.log(
    `\n✔ ${done} cidades ${dry ? 'receberiam' : 'receberam'} região` +
      (missing.length ? `; sem região: ${missing.join(', ')}` : ''),
  );
  if (missing.length && regions.size < 100)
    console.log('  Rodou o db:seed? As regiões dos outros países entram por ele.');
}

main()
  .catch((e) => {
    console.error(`\n✘ ${e instanceof Error ? e.message : e}\n`);
    process.exitCode = 1;
  })
  .finally(closeDb);
