/**
 * Junta estádios duplicados (o provedor manda o mesmo estádio com IDs e nomes
 * diferentes, ex.: "Morumbi" e "MorumBIS").
 *
 *   npm run stadiums:dedupe -w @pf/api                  # só mostra a lista (padrão)
 *   npm run stadiums:dedupe -w @pf/api -- --apply       # junta os grupos marcados "juntar"
 *   npm run stadiums:dedupe -w @pf/api -- --apply --grupos 1,4
 *                                                       # junta só esses grupos (inclusive os "revisar")
 *
 * Fica o estádio com mais partidas; as partidas e os vínculos com clubes dos
 * outros passam para ele, e os dados que faltarem nele (capacidade, coordenadas,
 * cidade) vêm dos outros. Não chama a API.
 */
import { count, eq, inArray, sql } from 'drizzle-orm';
import { closeDb, getDb, type Db } from '../src/db/client';
import * as t from '../src/db/schema';
import {
  compareStadiums,
  groupDuplicates,
  isSameStadium,
  isSuspect,
} from '../src/ingestion/stadiumMatch';

const apply = process.argv.includes('--apply');
const picked = (() => {
  const i = process.argv.indexOf('--grupos');
  return i > -1 ? new Set(process.argv[i + 1]?.split(',').map(Number)) : null;
})();

async function load(db: Db) {
  const [rows, counts, clubLinks] = await Promise.all([
    db
      .select({
        id: t.stadiums.id,
        externalId: t.stadiums.externalId,
        name: t.stadiums.name,
        capacity: t.stadiums.capacity,
        cityId: t.stadiums.cityId,
        cityName: t.cities.name,
        lat: t.stadiums.lat,
        lng: t.stadiums.lng,
      })
      .from(t.stadiums)
      .leftJoin(t.cities, eq(t.cities.id, t.stadiums.cityId)),
    db.select({ id: t.matches.stadiumId, n: count() }).from(t.matches).groupBy(t.matches.stadiumId),
    db
      .select({ id: t.clubStadiums.stadiumId, club: t.clubs.name })
      .from(t.clubStadiums)
      .innerJoin(t.clubs, eq(t.clubs.id, t.clubStadiums.clubId)),
  ]);
  const matchCount = new Map(counts.map((c) => [c.id, c.n]));
  return rows.map((r) => ({
    ...r,
    lat: r.lat === null ? null : Number(r.lat),
    lng: r.lng === null ? null : Number(r.lng),
    matchCount: matchCount.get(r.id) ?? 0,
    clubs: clubLinks.filter((c) => c.id === r.id).map((c) => c.club),
  }));
}

type Stadium = Awaited<ReturnType<typeof load>>[number];

const fmt = new Intl.NumberFormat('pt-BR');

function describe(s: Stadium) {
  const where = s.lat !== null ? `${s.lat.toFixed(4)}, ${s.lng!.toFixed(4)}` : 'sem coordenadas';
  const clubs = s.clubs.length ? `, casa de ${s.clubs.join(' e ')}` : '';
  return (
    `#${s.id} "${s.name}" (ID externo ${s.externalId}), ${s.cityName ?? 'cidade ?'}, ${where}, ` +
    `${fmt.format(s.matchCount)} partidas${clubs}`
  );
}

function evidence(keeper: Stadium, other: Stadium) {
  const e = compareStadiums(keeper, other);
  const parts = [
    e.meters !== null ? `${fmt.format(Math.round(e.meters))} m` : 'distância desconhecida',
    e.similar ? 'nome parecido' : 'nome diferente',
    e.sameCity ? 'mesma cidade' : 'outra cidade',
  ];
  return parts.join(', ');
}

async function merge(db: Db, keeper: Stadium, dups: Stadium[]) {
  const ids = dups.map((d) => d.id);
  const first = <K extends keyof Stadium>(k: K) =>
    keeper[k] ?? dups.find((d) => d[k] !== null)?.[k] ?? null;
  const lat = first('lat') as number | null;
  const lng = lat === keeper.lat ? keeper.lng : (dups.find((d) => d.lat === lat)?.lng ?? null);

  await db.transaction(async (tx) => {
    await tx
      .update(t.stadiums)
      .set({
        capacity: first('capacity') as number | null,
        cityId: first('cityId') as number | null,
        lat: lat === null ? null : String(lat),
        lng: lng === null ? null : String(lng),
      })
      .where(eq(t.stadiums.id, keeper.id));

    // Partidas: passam para o estádio que fica, já com a coordenada dele.
    await tx
      .update(t.matches)
      .set({
        stadiumId: keeper.id,
        ...(lat !== null && lng !== null
          ? {
              locationSource: 'STADIUM' as const,
              locationLat: String(lat),
              locationLng: String(lng),
            }
          : {}),
      })
      .where(inArray(t.matches.stadiumId, ids));

    // Vínculos com clubes: sem repetir o clube que já manda jogos no que fica.
    const links = await tx
      .select()
      .from(t.clubStadiums)
      .where(inArray(t.clubStadiums.stadiumId, [keeper.id, ...ids]));
    const kept = new Map(links.filter((l) => l.stadiumId === keeper.id).map((l) => [l.clubId, l]));
    for (const l of links.filter((x) => x.stadiumId !== keeper.id)) {
      const existing = kept.get(l.clubId);
      if (existing) {
        if (l.isPrimary && !existing.isPrimary) {
          await tx
            .update(t.clubStadiums)
            .set({ isPrimary: true })
            .where(eq(t.clubStadiums.id, existing.id));
          existing.isPrimary = true;
        }
        await tx.delete(t.clubStadiums).where(eq(t.clubStadiums.id, l.id));
      } else {
        await tx
          .update(t.clubStadiums)
          .set({ stadiumId: keeper.id })
          .where(eq(t.clubStadiums.id, l.id));
        kept.set(l.clubId, { ...l, stadiumId: keeper.id });
      }
    }

    await tx
      .delete(t.unmatchedLocations)
      .where(
        sql`${t.unmatchedLocations.entityType} = 'STADIUM' and ${inArray(t.unmatchedLocations.entityId, ids)}`,
      );
    await tx.delete(t.stadiums).where(inArray(t.stadiums.id, ids));
  });
}

async function main() {
  const db = getDb();
  const all = await load(db);
  const groups = groupDuplicates(all, isSuspect);
  console.log(
    `\n${all.length} estádios no banco, ${groups.length} grupos suspeitos de duplicata.\n`,
  );

  const toMerge: { n: number; keeper: Stadium; dups: Stadium[] }[] = [];
  groups.forEach((g, i) => {
    const n = i + 1;
    const [keeper, ...rest] = g;
    const certain = rest.every((s) => isSameStadium(compareStadiums(keeper, s)));
    const chosen = picked ? picked.has(n) : certain;
    console.log(`Grupo ${n}: ${certain ? 'juntar' : 'revisar (só uma das pistas bate)'}`);
    console.log(`  fica   ${describe(keeper)}`);
    for (const s of rest) console.log(`  junta  ${describe(s)}\n         ${evidence(keeper, s)}`);
    console.log('');
    if (chosen) toMerge.push({ n, keeper, dups: rest });
  });

  if (!apply) {
    console.log(
      `Simulação: nada foi gravado. ${toMerge.length} grupos seriam juntados ` +
        `(${toMerge.map((g) => g.n).join(', ') || 'nenhum'}).\n` +
        'Para gravar: --apply (ou --apply --grupos 1,2 para escolher).\n',
    );
    return;
  }
  for (const g of toMerge) {
    await merge(db, g.keeper, g.dups);
    console.log(
      `✔ Grupo ${g.n}: ${g.dups.length} juntado(s) em #${g.keeper.id} "${g.keeper.name}"`,
    );
  }
  console.log(`\n${toMerge.length} grupos juntados.\n`);
}

main()
  .catch((e) => {
    console.error(`\n✘ ${e instanceof Error ? e.message : e}\n`);
    process.exitCode = 1;
  })
  .finally(closeDb);
