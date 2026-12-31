import { and, asc, eq, inArray, like, type SQL } from 'drizzle-orm';
import type { StadiumDTO, StadiumSummaryDTO } from '@pf/shared';
import type { Db } from '../db/client';
import { cities, clubs, clubStadiums, countries, regions, stadiums } from '../db/schema';
import { club, clubColumns, located } from './mappers';

/** Consulta base: estádio + cidade + estado + país, com a localização já resolvida. */
function baseQuery(db: Db) {
  return db
    .select({
      stadium: stadiums,
      cityName: cities.name,
      cityLat: cities.lat,
      cityLng: cities.lng,
      regionId: regions.geoKey,
      regionName: regions.name,
      countryCode: countries.code,
      countryName: countries.name,
    })
    .from(stadiums)
    .leftJoin(cities, eq(cities.id, stadiums.cityId))
    .leftJoin(regions, eq(regions.id, cities.regionId))
    .leftJoin(countries, eq(countries.id, cities.countryId));
}

type Row = Awaited<ReturnType<ReturnType<typeof baseQuery>['execute']>>[number];

/** Clubes da casa de cada estádio, numa consulta só. */
async function clubsByStadium(db: Db, stadiumIds: number[]) {
  const map = new Map<number, ReturnType<typeof club>[]>();
  if (!stadiumIds.length) return map;
  const rows = await db
    .select({ stadiumId: clubStadiums.stadiumId, club: clubColumns(clubs) })
    .from(clubStadiums)
    .innerJoin(clubs, eq(clubs.id, clubStadiums.clubId))
    .where(and(inArray(clubStadiums.stadiumId, stadiumIds), eq(clubStadiums.isPrimary, true)))
    .orderBy(asc(clubs.name));
  for (const r of rows) map.set(r.stadiumId, [...(map.get(r.stadiumId) ?? []), club(r.club)]);
  return map;
}

function toSummary(r: Row, clubList: ReturnType<typeof club>[] = []): StadiumSummaryDTO {
  const s = r.stadium;
  return {
    id: s.id,
    name: s.name,
    capacity: s.capacity,
    cityName: r.cityName,
    regionId: r.regionId,
    countryCode: r.countryCode,
    // Coordenada própria do estádio; sem ela, a da cidade (§7).
    location: located(s.lat, s.lng, 'STADIUM') ?? located(r.cityLat, r.cityLng, 'CITY'),
    clubs: clubList,
  };
}

async function list(db: Db, where: SQL | undefined, limit?: number) {
  const q = baseQuery(db).where(where).orderBy(asc(stadiums.name));
  const rows = limit ? await q.limit(limit) : await q;
  const clubMap = await clubsByStadium(
    db,
    rows.map((r) => r.stadium.id),
  );
  return rows.map((r) => toSummary(r, clubMap.get(r.stadium.id)));
}

export const listStadiumsByRegion = (db: Db, regionId: number) =>
  list(db, eq(cities.regionId, regionId));

export const listStadiumsByCountry = (db: Db, countryId: number) =>
  list(db, eq(cities.countryId, countryId));

export const searchStadiums = (db: Db, q: string, limit = 8) =>
  list(db, like(stadiums.name, `%${q}%`), limit);

/** Estádios do clube, o principal primeiro (o globo e o painel usam o primeiro). */
export async function listStadiumsByClub(db: Db, clubId: number) {
  const links = await db
    .select({ stadiumId: clubStadiums.stadiumId, isPrimary: clubStadiums.isPrimary })
    .from(clubStadiums)
    .where(eq(clubStadiums.clubId, clubId));
  if (!links.length) return [];
  const primary = new Set(links.filter((l) => l.isPrimary).map((l) => l.stadiumId));
  const found = await list(
    db,
    inArray(
      stadiums.id,
      links.map((l) => l.stadiumId),
    ),
  );
  return [...found].sort((a, b) => Number(primary.has(b.id)) - Number(primary.has(a.id)));
}

export async function findStadium(db: Db, id: number): Promise<StadiumDTO | null> {
  const [row] = await baseQuery(db).where(eq(stadiums.id, id));
  if (!row) return null;

  const clubMap = await clubsByStadium(db, [id]);
  const s = row.stadium;
  return {
    ...toSummary(row, clubMap.get(id)),
    stadiumType: s.stadiumType,
    tiers: s.tiers,
    hasRoof: s.hasRoof,
    modelUrl: s.modelUrl,
    regionName: row.regionName,
    country: row.countryCode ? { code: row.countryCode, name: row.countryName! } : null,
  };
}
