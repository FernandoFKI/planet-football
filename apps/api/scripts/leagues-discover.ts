/**
 * Descobre o ID de uma competição na API-Football e grava no catálogo
 * (src/integrations/catalog/data/league-ids.json).
 *
 *   npm run leagues:discover -w @pf/api -- --country "Brazil" --name "Serie B"
 *   npm run leagues:discover -w @pf/api -- --comp championship
 *   npm run leagues:discover -w @pf/api -- --missing          # todas sem ID (1 chamada por país)
 *   npm run leagues:discover -w @pf/api -- --comp paulistao --id 475   # escolhe entre candidatos
 *
 * Opções:
 *   --country, --name  país como a API escreve (Brazil, England, Spain, France,
 *                      Saudi-Arabia, USA, World) e nome da competição
 *   --comp <slug>      entrada do catálogo (leagueCatalog.ts)
 *   --missing          todas as entradas sem ID ou com ID não conferido
 *   --season 2024      temporada para mostrar a cobertura (eventos, escalações…)
 *   --id N             grava este ID (precisa estar entre os candidatos)
 *   --dry              só mostra, não grava
 *   --refresh          ignora o cache
 *
 * Custo: 1 chamada por país (GET /leagues?country=…), guardada em
 * replays/raw/cache; repetir custa 0. Depois de gravar, faça commit do JSON.
 */
import { join } from 'node:path';
import '../src/config/env'; // carrega o apps/api/.env (chave da API)
import {
  discoverLeague,
  entryFor,
  readIdsFile,
  withLeagueId,
  writeLeagueIds,
} from '../src/integrations/catalog/discover';
import {
  CATALOG,
  catalogEntry,
  type CatalogEntry,
} from '../src/integrations/catalog/leagueCatalog';
import { ApiFootballClient } from '../src/integrations/providers/api-football/client';

function arg(name: string, fallback = '') {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')
    ? process.argv[i + 1]
    : fallback;
}

async function main() {
  const key = process.env.API_FOOTBALL_KEY;
  if (!key) throw new Error('Falta API_FOOTBALL_KEY no apps/api/.env');
  const season = Number(arg('season', '2024'));
  const dry = process.argv.includes('--dry');
  const forceId = arg('id') || undefined;
  const name = arg('name');
  const country = arg('country');

  let entries: CatalogEntry[] = [];
  if (process.argv.includes('--missing')) {
    const ids = readIdsFile();
    entries = CATALOG.filter((e) => !ids[e.slug]?.verified);
  } else if (arg('comp')) {
    const e = catalogEntry(arg('comp'));
    if (!e) throw new Error(`"${arg('comp')}" não está no catálogo (leagueCatalog.ts).`);
    entries = [e];
  } else if (country && name) {
    const e = entryFor(country, name);
    if (!e)
      throw new Error(
        `Nenhuma entrada do catálogo casa com "${name}" (${country}). Acrescente uma em leagueCatalog.ts (com as regras em rules.ts ou estaduais.json) e rode de novo.`,
      );
    entries = [e];
  } else {
    throw new Error('Use --comp <slug>, --country "<país>" --name "<nome>" ou --missing.');
  }

  const client = new ApiFootballClient({
    key,
    cacheDir: join(process.cwd(), 'replays', 'raw', 'cache'),
    preferCache: !process.argv.includes('--refresh'),
    log: (m) => console.log(m),
  });

  let ids = readIdsFile();
  let changed = 0;
  for (const entry of entries) {
    const r = await discoverLeague(client, entry, { season, forceId, name: name || undefined });
    console.log(`\n${entry.name} (${entry.providerCountry}):`);
    for (const c of r.candidates) {
      const cov = c.coverage
        ? `eventos ${c.coverage.events ? 'sim' : 'não'}, escalações ${c.coverage.lineups ? 'sim' : 'não'}, estatísticas ${c.coverage.statistics ? 'sim' : 'não'}`
        : `sem a temporada ${season}`;
      console.log(
        `  ${c === r.chosen ? '→' : ' '} ${c.id.padStart(5)}  ${c.name} [${c.type}] — ${cov}`,
      );
    }
    if (!r.chosen) {
      console.log(`  ✘ ${r.problem}`);
      continue;
    }
    const before = ids[entry.slug]?.apiFootball;
    if (before && before !== r.chosen.id)
      console.log(`  ! o catálogo tinha ${before}; passa a ser ${r.chosen.id}`);
    ids = withLeagueId(
      ids,
      entry.slug,
      r.chosen.id,
      `leagues:discover em ${new Date().toISOString().slice(0, 10)}: GET /leagues?country=${entry.providerCountry} → "${r.chosen.name}"`,
    );
    changed++;
  }
  if (changed && !dry) {
    writeLeagueIds(ids);
    console.log(
      `\n✔ ${changed} ID(s) gravado(s) em src/integrations/catalog/data/league-ids.json (faça commit).`,
    );
  } else if (dry) console.log('\n(--dry: nada gravado)');
  console.log(
    `  Chamadas usadas: ${client.calls}, restantes hoje: ${client.remainingToday ?? '?'}\n`,
  );
}

main().catch((e) => {
  console.error(`\n✘ ${e instanceof Error ? e.message : e}\n`);
  process.exitCode = 1;
});
