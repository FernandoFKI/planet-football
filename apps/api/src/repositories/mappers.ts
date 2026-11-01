import type { AnyMySqlColumn } from 'drizzle-orm/mysql-core';
import type { ClubSummaryDTO, Located, LocationSource } from '@pf/shared';
import { localMediaUrl } from '../services/media.service';

/** DECIMAL do MySQL chega como string; null continua null. */
export const num = (v: string | number | null | undefined) =>
  v === null || v === undefined ? null : Number(v);

export function located(
  lat: string | null | undefined,
  lng: string | null | undefined,
  source: LocationSource,
): Located | null {
  const a = num(lat);
  const b = num(lng);
  return a === null || b === null ? null : { lat: a, lng: b, source };
}

export function club(row: {
  id: number;
  name: string;
  shortName: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  textColor: string | null;
}): ClubSummaryDTO {
  return {
    id: row.id,
    name: row.name,
    shortName: row.shortName,
    logoUrl: localMediaUrl(row.logoUrl),
    primaryColor: row.primaryColor,
    secondaryColor: row.secondaryColor,
    textColor: row.textColor,
  };
}

const CLUB_KEYS = [
  'id',
  'name',
  'shortName',
  'logoUrl',
  'primaryColor',
  'secondaryColor',
  'textColor',
] as const;
type ClubKey = (typeof CLUB_KEYS)[number];

/** Colunas de resumo de clube; funciona com a tabela e com aliases (mandante/visitante). */
export function clubColumns<T extends Record<ClubKey, AnyMySqlColumn>>(c: T): Pick<T, ClubKey> {
  return Object.fromEntries(CLUB_KEYS.map((k) => [k, c[k]])) as Pick<T, ClubKey>;
}
