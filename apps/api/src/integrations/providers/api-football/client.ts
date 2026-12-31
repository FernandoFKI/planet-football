/**
 * Cliente HTTP da API-Football v3. Guarda toda resposta em disco
 * (replays/raw/cache) e pode reaproveitá-la, para economizar a cota diária.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'https://v3.football.api-sports.io';

export class ApiFootballError extends Error {}

/**
 * Parou antes de gastar cota além do combinado (`--budget`) ou do que resta no
 * dia. Tudo o que já veio está no cache e no banco: rodar de novo continua daqui.
 */
export class BudgetExceededError extends ApiFootballError {
  constructor(readonly reason: 'budget' | 'daily') {
    super(
      reason === 'budget'
        ? 'orçamento de chamadas desta execução atingido'
        : 'cota do dia da API-Football acabou',
    );
  }
}

export interface ApiFootballClientOptions {
  key: string;
  /** Pasta onde as respostas são gravadas. */
  cacheDir?: string;
  /** Usa a resposta gravada quando existir (sem gastar chamada). */
  preferCache?: boolean;
  /** Espaço mínimo entre chamadas. Plano gratuito: ~10/min (6,5 s). Planos pagos: bem menos. */
  minIntervalMs?: number;
  log?: (msg: string) => void;
  /** Máximo de chamadas de verdade nesta execução (o cache não conta). */
  maxCalls?: number;
  /** Para quando a API disser que restam só estas chamadas no dia (padrão 0). */
  reserve?: number;
}

export class ApiFootballClient {
  calls = 0;
  remainingToday: number | null = null;
  private lastCall = 0;

  constructor(private readonly opts: ApiFootballClientOptions) {
    if (opts.cacheDir) mkdirSync(opts.cacheDir, { recursive: true });
  }

  private cacheFile(path: string, params: Record<string, string>) {
    const slug = [path.replace(/\//g, ''), ...Object.entries(params).map(([k, v]) => `${k}-${v}`)]
      .join('_')
      .replace(/[^a-zA-Z0-9_-]/g, '');
    return this.opts.cacheDir ? join(this.opts.cacheDir, `${slug}.json`) : null;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async get(path: string, params: Record<string, string>, legacyCache?: string): Promise<any[]> {
    const file = this.cacheFile(path, params);
    if (this.opts.preferCache) {
      for (const f of [file, legacyCache]) {
        if (f && existsSync(f)) {
          const cached = JSON.parse(readFileSync(f, 'utf8'));
          if (errorsOf(cached)) continue; // resposta de erro antiga: chama de novo
          this.opts.log?.(`  ↺ ${path} ${JSON.stringify(params)} (do cache)`);
          return this.unwrap(cached);
        }
      }
    }

    // Orçamento: para antes de gastar a chamada (nada fica pela metade no banco).
    if (this.opts.maxCalls !== undefined && this.calls >= this.opts.maxCalls)
      throw new BudgetExceededError('budget');
    if (this.remainingToday !== null && this.remainingToday <= (this.opts.reserve ?? 0))
      throw new BudgetExceededError('daily');

    // Espaça as chamadas para respeitar o limite por minuto do plano.
    const wait = this.lastCall + (this.opts.minIntervalMs ?? 6500) - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.lastCall = Date.now();

    const url = new URL(BASE + path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const res = await fetch(url, { headers: { 'x-apisports-key': this.opts.key } });
    this.calls++;
    const remaining = res.headers.get('x-ratelimit-requests-remaining');
    if (remaining !== null) this.remainingToday = Number(remaining);
    if (res.status === 429) throw new BudgetExceededError('daily');
    if (!res.ok) throw new ApiFootballError(`HTTP ${res.status} em ${path}`);

    const text = await res.text();
    const body = JSON.parse(text);
    // Só guarda respostas boas; um erro salvo seria "reaproveitado" para sempre.
    if (file && !errorsOf(body)) writeFileSync(file, text, 'utf8');
    this.opts.log?.(
      `  ✔ ${path} ${JSON.stringify(params)} (${this.remainingToday ?? '?'} restantes hoje)`,
    );
    return this.unwrap(body);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private unwrap(body: any): any[] {
    const message = errorsOf(body);
    if (message) throw new ApiFootballError(message);
    return body.response ?? [];
  }
}

/** Mensagem de erro do envelope da API, ou null se a resposta é boa. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function errorsOf(body: any): string | null {
  const e = body?.errors;
  if (!e || (Array.isArray(e) ? e.length === 0 : Object.keys(e).length === 0)) return null;
  return Array.isArray(e) ? e.join(' | ') : Object.values(e).join(' | ');
}
