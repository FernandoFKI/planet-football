import { useSyncExternalStore } from 'react';
import type { ClubSummaryDTO } from '@pf/shared';

/**
 * Clubes que a pessoa segue. Ficam só no navegador (sem conta): guardamos o
 * resumo do clube para mostrar a lista sem consultar o servidor.
 */
const KEY = 'pf:favorite-clubs';
const MAX = 12;

type Listener = () => void;
const listeners = new Set<Listener>();
let cache: ClubSummaryDTO[] | null = null;

function read(): ClubSummaryDTO[] {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    cache = Array.isArray(parsed)
      ? parsed.filter(
          (c): c is ClubSummaryDTO => typeof c?.id === 'number' && typeof c?.name === 'string',
        )
      : [];
  } catch {
    cache = []; // armazenamento bloqueado ou dado corrompido: começa vazio
  }
  return cache;
}

function write(next: ClubSummaryDTO[]) {
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
  listeners.forEach((l) => l());
}

const summary = (c: ClubSummaryDTO): ClubSummaryDTO => ({
  id: c.id,
  name: c.name,
  shortName: c.shortName,
  logoUrl: c.logoUrl,
  primaryColor: c.primaryColor,
  secondaryColor: c.secondaryColor,
  textColor: c.textColor,
});

export function toggleFavorite(club: ClubSummaryDTO) {
  const list = read();
  write(
    list.some((c) => c.id === club.id)
      ? list.filter((c) => c.id !== club.id)
      : [summary(club), ...list].slice(0, MAX),
  );
}

function subscribe(l: Listener) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = null; // outra aba mudou a lista
    l();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener('storage', onStorage);
  };
}

const EMPTY: ClubSummaryDTO[] = [];

export function useFavorites() {
  const list = useSyncExternalStore(subscribe, read, () => EMPTY);
  return {
    list,
    ids: new Set(list.map((c) => c.id)),
    isFavorite: (id: number) => list.some((c) => c.id === id),
    toggle: toggleFavorite,
  };
}

/** Só para testes. */
export function resetFavoritesCache() {
  cache = null;
}
