/**
 * Duplicatas de estádio: a API-Football às vezes manda o mesmo estádio com IDs e
 * nomes diferentes ("Morumbi" e "MorumBIS"). Funções puras, usadas na ingestão
 * (para reaproveitar o estádio que já existe) e no stadiums:dedupe (para juntar
 * os que já entraram duplicados).
 */
import { normalizeName } from './location';

/** Distância máxima para dois estádios serem o mesmo lugar. */
export const SAME_PLACE_METERS = 500;

export interface StadiumCandidate {
  id: number;
  name: string;
  cityId: number | null;
  lat: number | null;
  lng: number | null;
}

/** Palavras que não distinguem um estádio de outro. */
const GENERIC = new Set([
  'estadio',
  'arena',
  'stadium',
  'municipal',
  'de',
  'do',
  'da',
  'dos',
  'das',
]);

/** Nome sem acentos, maiúsculas e palavras genéricas: "Estádio do Morumbi" → "morumbi". */
export function stadiumKey(name: string) {
  const words = normalizeName(name).split(' ');
  const core = words.filter((w) => !GENERIC.has(w));
  return (core.length ? core : words).join(' ');
}

function levenshtein(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

/**
 * Nomes parecidos depois de normalizar: iguais, um contido no outro
 * ("morumbi" em "morumbis") ou com até ~20% de letras trocadas.
 */
export function similarNames(a: string, b: string) {
  const x = stadiumKey(a);
  const y = stadiumKey(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  if (short.length >= 5 && long.includes(short)) return true;
  // nomes curtos ("x" e "y") não entram: uma letra trocada já muda tudo
  return long.length >= 5 && levenshtein(x, y) <= Math.max(1, Math.floor(long.length * 0.2));
}

/** Distância em metros entre dois pontos (haversine). */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

const pointOf = (s: StadiumCandidate) =>
  s.lat !== null && s.lng !== null ? { lat: s.lat, lng: s.lng } : null;

export interface PairEvidence {
  /** Distância entre as coordenadas próprias (null se algum não tem). */
  meters: number | null;
  near: boolean;
  similar: boolean;
  sameCity: boolean;
}

export function compareStadiums(a: StadiumCandidate, b: StadiumCandidate): PairEvidence {
  const pa = pointOf(a);
  const pb = pointOf(b);
  const meters = pa && pb ? distanceMeters(pa, pb) : null;
  return {
    meters,
    near: meters !== null && meters < SAME_PLACE_METERS,
    similar: similarNames(a.name, b.name),
    sameCity: a.cityId !== null && a.cityId === b.cityId,
  };
}

/**
 * Mesmo estádio com certeza razoável: nome parecido e no mesmo lugar (a menos de
 * 500 m; ou, sem coordenadas, na mesma cidade). Só perto ou só nome parecido não
 * basta: dois estádios podem ser vizinhos, e há "Arena" com nome igual em cidades
 * diferentes.
 */
export function isSameStadium(e: PairEvidence) {
  return e.similar && (e.near || (e.meters === null && e.sameCity));
}

/** Suspeito (para a lista de revisão): perto, ou nome parecido na mesma cidade. */
export function isSuspect(e: PairEvidence) {
  return e.near || (e.similar && (e.sameCity || e.meters !== null));
}

/**
 * Procura, entre os estádios existentes, um que seja o mesmo do que chegou. Se
 * houver mais de um, fica o mais próximo.
 */
export function findSameStadium<T extends StadiumCandidate>(
  incoming: Omit<StadiumCandidate, 'id'>,
  existing: T[],
): T | null {
  let best: { s: T; meters: number } | null = null;
  for (const s of existing) {
    const e = compareStadiums({ ...incoming, id: -1 }, s);
    if (!isSameStadium(e)) continue;
    const meters = e.meters ?? SAME_PLACE_METERS;
    if (!best || meters < best.meters) best = { s, meters };
  }
  return best?.s ?? null;
}

/**
 * Agrupa duplicatas (componentes ligados pela regra `link`). Cada grupo vem com o
 * estádio que fica primeiro: o de mais partidas (empate: o de menor id).
 */
export function groupDuplicates<T extends StadiumCandidate & { matchCount: number }>(
  stadiums: T[],
  link: (e: PairEvidence) => boolean = isSameStadium,
): T[][] {
  const parent = stadiums.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  for (let i = 0; i < stadiums.length; i++)
    for (let j = i + 1; j < stadiums.length; j++)
      if (link(compareStadiums(stadiums[i], stadiums[j]))) parent[root(j)] = root(i);
  const groups = new Map<number, T[]>();
  stadiums.forEach((s, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), s]));
  return [...groups.values()]
    .filter((g) => g.length > 1)
    .map((g) => g.sort((a, b) => b.matchCount - a.matchCount || a.id - b.id));
}
