/**
 * Caches pequenos em memória, com prazo e teto de itens (a API roda numa
 * instância só, com 512 MB no plano gratuito: nada pode crescer sem limite).
 */

/** Mapa com prazo por item e teto de itens; ao passar do teto, sai o usado há mais tempo. */
export class LruTtl<K, V> {
  private readonly items = new Map<K, { value: V; expires: number }>();

  constructor(
    readonly maxItems: number,
    readonly ttlMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  get(key: K): V | undefined {
    const item = this.items.get(key);
    if (!item) return undefined;
    if (item.expires <= this.now()) {
      this.items.delete(key);
      return undefined;
    }
    // reinsere para marcar como usado agora (o Map guarda a ordem de inserção)
    this.items.delete(key);
    this.items.set(key, item);
    return item.value;
  }

  has(key: K) {
    return this.get(key) !== undefined;
  }

  set(key: K, value: V) {
    this.items.delete(key);
    this.items.set(key, { value, expires: this.now() + this.ttlMs });
    while (this.items.size > this.maxItems) {
      const oldest = this.items.keys().next().value as K;
      this.items.delete(oldest);
    }
  }

  delete(key: K) {
    this.items.delete(key);
  }

  clear() {
    this.items.clear();
  }

  get size() {
    return this.items.size;
  }
}

/**
 * Resultado de `load` guardado por `ttlMs`; pedidos ao mesmo tempo esperam a
 * mesma carga (uma consulta só, mesmo com 50 visitantes chegando juntos).
 * Se a carga falhar, nada fica guardado.
 */
export function memo<T>(ttlMs: number, load: () => Promise<T>, now: () => number = Date.now) {
  let value: { data: T; expires: number } | null = null;
  let pending: Promise<T> | null = null;
  const get = (): Promise<T> => {
    if (value && value.expires > now()) return Promise.resolve(value.data);
    if (!pending) {
      pending = load()
        .then((data) => {
          value = { data, expires: now() + ttlMs };
          return data;
        })
        .finally(() => {
          pending = null;
        });
    }
    return pending;
  };
  get.clear = () => {
    value = null;
  };
  return get;
}

/** `count` itens diferentes, ao acaso, sem mexer na lista original (Fisher–Yates parcial). */
export function sample<T>(list: readonly T[], count: number, random = Math.random): T[] {
  const copy = [...list];
  const n = Math.min(count, copy.length);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(random() * (copy.length - i));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}
