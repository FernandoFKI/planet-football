import { asc, count, eq, sql } from 'drizzle-orm';
import type { CountryDTO, CountryWithStadiumsDTO, RegionDTO } from '@pf/shared';
import type { Db } from '../db/client';
import { cities, countries, regions, stadiums } from '../db/schema';
import { num } from './mappers';

const toCountry = (c: typeof countries.$inferSelect): CountryDTO => ({
  code: c.code,
  iso2: c.iso2,
  name: c.name,
  geoKey: c.geoKey,
  centroid: { lat: num(c.centroidLat)!, lng: num(c.centroidLng)! },
});

export async function listCountries(db: Db): Promise<CountryDTO[]> {
  const rows = await db.select().from(countries).orderBy(asc(countries.name));
  return rows.map(toCountry);
}

/** Países que têm estádio (pela cidade do estádio), com mais estádios primeiro. */
export async function listCountriesWithStadiums(db: Db): Promise<CountryWithStadiumsDTO[]> {
  const rows = await db
    .select({
      code: countries.code,
      iso2: countries.iso2,
      name: countries.name,
      stadiumCount: count(stadiums.id),
    })
    .from(countries)
    .innerJoin(cities, eq(cities.countryId, countries.id))
    .innerJoin(stadiums, eq(stadiums.cityId, cities.id))
    .groupBy(countries.id)
    .orderBy(sql`count(${stadiums.id}) desc`, asc(countries.name));
  return rows.map((r) => ({ ...r, stadiumCount: Number(r.stadiumCount) }));
}

export async function findCountry(db: Db, code: string) {
  const [row] = await db.select().from(countries).where(eq(countries.code, code.toUpperCase()));
  return row ? { ...toCountry(row), id: row.id } : null;
}

export async function listRegions(db: Db, countryId: number): Promise<RegionDTO[]> {
  const rows = await db
    .select({
      geoKey: regions.geoKey,
      code: regions.code,
      name: regions.name,
      lat: regions.centroidLat,
      lng: regions.centroidLng,
      stadiumCount: count(stadiums.id),
    })
    .from(regions)
    .leftJoin(cities, eq(cities.regionId, regions.id))
    .leftJoin(stadiums, eq(stadiums.cityId, cities.id))
    .where(eq(regions.countryId, countryId))
    .groupBy(regions.id)
    .orderBy(asc(regions.name));

  return rows.map((r) => ({
    id: r.geoKey,
    code: r.code,
    name: r.name,
    centroid: { lat: num(r.lat)!, lng: num(r.lng)! },
    stadiumCount: Number(r.stadiumCount),
  }));
}

export async function findRegion(db: Db, geoKey: string) {
  const [row] = await db
    .select()
    .from(regions)
    .where(eq(sql`UPPER(${regions.geoKey})`, geoKey.toUpperCase()));
  return row ?? null;
}
