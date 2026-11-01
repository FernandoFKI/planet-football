/**
 * Regras de localização (ARCHITECTURE.md §7). Funções puras: sem banco.
 */

/** "São Paulo " → "sao paulo". Usado para casar nomes do provedor com o seed. */
export function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * A API-Football manda a cidade do estádio como "Cidade, Estado"
 * (ex.: "Rio de Janeiro, Rio de Janeiro"). Às vezes vem só a cidade.
 */
export function splitProviderCity(raw: string | null | undefined): {
  city: string;
  region: string | null;
} | null {
  if (!raw?.trim()) return null;
  const [city, ...rest] = raw.split(',').map((p) => p.trim());
  return { city, region: rest.length ? rest.join(', ') : null };
}

export type LocationSource = 'STADIUM' | 'CITY' | 'CLUB' | 'NONE';
type Point = { lat: number; lng: number } | null | undefined;

/** Estádio → cidade → clube mandante → sem marcador. */
export function resolveLocation(stadium: Point, city: Point, club: Point) {
  const pick: [LocationSource, Point][] = [
    ['STADIUM', stadium],
    ['CITY', city],
    ['CLUB', club],
  ];
  for (const [source, p] of pick) {
    if (p && Number.isFinite(p.lat) && Number.isFinite(p.lng)) {
      return { source, lat: p.lat, lng: p.lng };
    }
  }
  return { source: 'NONE' as const, lat: null, lng: null };
}

export type StadiumType = 'SMALL' | 'MEDIUM' | 'LARGE' | 'ARENA';

/** Porte do estádio procedural a partir da capacidade. */
export function stadiumTypeFor(capacity: number | null | undefined): StadiumType {
  if (!capacity) return 'MEDIUM';
  if (capacity < 15_000) return 'SMALL';
  if (capacity < 40_000) return 'MEDIUM';
  if (capacity < 60_000) return 'LARGE';
  return 'ARENA';
}
