/**
 * Limite de pedidos por IP (express-rate-limit, memória do processo: a API roda
 * numa instância só). Cada grupo de rotas tem a sua cota por minuto: as rotas
 * que mais pesam no banco (minijogos, busca) têm cotas menores.
 *
 * O IP vem de `req.ip`, que depende do `trust proxy` (TRUST_PROXY, ver env.ts):
 * com o número certo de proxies, um X-Forwarded-For forjado pelo cliente fica à
 * esquerda e é ignorado.
 */
import { Router, type Request, type RequestHandler, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { ApiError } from '@pf/shared';

/** Pedidos por minuto, por IP. */
export interface RateLimits {
  /** Todas as rotas de /api que não têm cota própria. */
  api: number;
  /** /api/media: escudos e fotos (uma tabela pede dezenas de uma vez). */
  media: number;
  /** /api/search (o site só pede depois de uma pausa na digitação). */
  search: number;
  /** /api/minigames/*: sorteios no banco. */
  minigames: number;
  /** POST /api/replay/*: iniciar e parar o replay. */
  replay: number;
}

export const DEFAULT_RATE_LIMITS: RateLimits = {
  api: 300,
  media: 600,
  search: 60,
  minigames: 30,
  replay: 10,
};

const WINDOW_MS = 60_000;

function limiter(limit: number, skip?: (req: Request) => boolean): RequestHandler {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit,
    // RateLimit e RateLimit-Policy (rascunho 8 da IETF) + Retry-After
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip,
    handler: (_req: Request, res: Response) => {
      const body: ApiError = {
        error: {
          code: 'RATE_LIMITED',
          message: 'Muitos pedidos em pouco tempo. Espere um minuto e tente de novo.',
        },
      };
      res.status(429).json(body);
    },
  });
}

/**
 * Rotas com cota própria não contam na cota geral (o caminho é relativo a /api).
 * Sem diferenciar maiúsculas: o Express acha /api/MINIGAMES/draft como a rota
 * normal, e sem o `i` esse pedido fugia da cota menor.
 */
const OWN_QUOTA = /^\/(media|search|minigames)(\/|$)/i;
const hasOwnQuota = (req: Request) =>
  OWN_QUOTA.test(req.path) || (req.method === 'POST' && /^\/replay\//i.test(req.path));

/**
 * Monta os limitadores. Use em `app.use('/api', ...)`, antes das rotas.
 * `null` desliga tudo (RATE_LIMIT=off: só para testes de ponta a ponta locais).
 */
export function apiRateLimits(limits: Partial<RateLimits> | null = {}) {
  const router = Router();
  if (limits === null) return router;
  const l = { ...DEFAULT_RATE_LIMITS, ...limits };
  const only =
    (prefix: RegExp, method?: string): ((req: Request) => boolean) =>
    (req) =>
      !prefix.test(req.path) || (!!method && req.method !== method);

  router.use(limiter(l.api, hasOwnQuota));
  router.use(limiter(l.media, only(/^\/media\//i)));
  router.use(limiter(l.search, only(/^\/search(\/|$)/i)));
  router.use(limiter(l.minigames, only(/^\/minigames\//i)));
  router.use(limiter(l.replay, only(/^\/replay\//i, 'POST')));
  return router;
}
