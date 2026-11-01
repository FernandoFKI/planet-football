import { asc, eq, like, or } from 'drizzle-orm';
import type { ClubDTO } from '@pf/shared';
import type { Db } from '../db/client';
import { cities, clubs, competitions, countries } from '../db/schema';
import { club, clubColumns } from './mappers';
import { localMediaUrl } from '../services/media.service';
import { listStadiumsByClub } from './stadium.repository';

export async function findClub(db: Db, id: number): Promise<ClubDTO | null> {
  const [row] = await db
    .select({
      club: clubColumns(clubs),
      countryCode: countries.code,
      countryName: countries.name,
      cityName: cities.name,
    })
    .from(clubs)
    .innerJoin(countries, eq(countries.id, clubs.countryId))
    .leftJoin(cities, eq(cities.id, clubs.cityId))
    .where(eq(clubs.id, id));
  if (!row) return null;
  return {
    ...club(row.club),
    country: { code: row.countryCode, name: row.countryName },
    cityName: row.cityName,
    stadiums: await listStadiumsByClub(db, id),
  };
}

export async function searchClubs(db: Db, q: string, limit = 8) {
  const rows = await db
    .select(clubColumns(clubs))
    .from(clubs)
    .where(or(like(clubs.name, `%${q}%`), like(clubs.shortName, `%${q}%`)))
    .orderBy(asc(clubs.name))
    .limit(limit);
  return rows.map(club);
}

export async function findCompetition(db: Db, id: number) {
  const [row] = await db.select().from(competitions).where(eq(competitions.id, id));
  return row ?? null;
}

export async function searchCompetitions(db: Db, q: string, limit = 5) {
  const rows = await db
    .select({ id: competitions.id, name: competitions.name, logoUrl: competitions.logoUrl })
    .from(competitions)
    .where(like(competitions.name, `%${q}%`))
    .orderBy(asc(competitions.name))
    .limit(limit);
  return rows.map((r) => ({ ...r, logoUrl: localMediaUrl(r.logoUrl) }));
}
