/**
 * Recordes dos minijogos no navegador (localStorage `pf:minijogos`), com
 * try/catch: navegação privada ou armazenamento cheio não quebram o jogo.
 * As abas se atualizam pelo evento `storage`.
 */
import { useSyncExternalStore } from 'react';

export type GameId = 'placar' | 'estadio' | 'sorteio';

export interface GameRecord {
  /** Melhor pontuação (no sorteio: a fase mais longe, 3 = campeão). */
  best: number;
  plays: number;
  /** Títulos (só no sorteio). */
  titles?: number;
}

type Records = Partial<Record<GameId, GameRecord>>;

const KEY = 'pf:minijogos';
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: Records } = { raw: null, value: {} };

function read(): Records {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return cache.value;
  }
  if (raw === cache.raw) return cache.value;
  let value: Records = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
      value = sanitize(parsed as Record<string, unknown>);
  } catch {
    value = {};
  }
  cache = { raw, value };
  return value;
}

const GAMES: GameId[] = ['placar', 'estadio', 'sorteio'];
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);

/** O localStorage é editável por quem usa: só números finitos e não negativos passam. */
function sanitize(parsed: Record<string, unknown>): Records {
  const out: Records = {};
  for (const game of GAMES) {
    const r = parsed[game];
    if (!r || typeof r !== 'object') continue;
    const { best, plays, titles } = r as Record<string, unknown>;
    out[game] = {
      best: count(best),
      plays: count(plays),
      ...(game === 'sorteio' ? { titles: count(titles) } : {}),
    };
  }
  return out;
}

/** Guarda o resultado de uma partida e diz se bateu o recorde. */
export function saveResult(game: GameId, score: number, title = false): boolean {
  const all = read();
  const old = all[game];
  const record: GameRecord = {
    best: Math.max(old?.best ?? 0, score),
    plays: (old?.plays ?? 0) + 1,
    ...(game === 'sorteio' ? { titles: (old?.titles ?? 0) + (title ? 1 : 0) } : {}),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...all, [game]: record }));
  } catch {
    // sem armazenamento: o recorde vale só nesta visita
    cache = { raw: cache.raw, value: { ...all, [game]: record } };
  }
  listeners.forEach((l) => l());
  return !old || score > old.best;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === KEY && listener();
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useRecords(): Records {
  return useSyncExternalStore(subscribe, read, () => ({}));
}
