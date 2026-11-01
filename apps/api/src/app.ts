import { existsSync } from 'node:fs';
import { join } from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import compression from 'compression';
import cors from 'cors';
import type { ApiError, LiveStatusDTO } from '@pf/shared';
import { env } from './config/env';
import { AppError, handle } from './http/errors';
import type { ReplayManager } from './live/replayManager';
import type { LiveScheduler } from './live/scheduler';
import { routes } from './routes';
import { replayRoutes } from './routes/replay';

export interface AppOptions {
  replay?: ReplayManager | null;
  scheduler?: LiveScheduler | null;
  /** Build do frontend para servir no mesmo endereço (produção). */
  webDist?: string | null;
}

export function createApp(options: AppOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(compression());
  // Em produção o frontend vem do mesmo endereço; CORS só importa no desenvolvimento.
  app.use(cors({ origin: env.corsOrigin }));
  app.use(express.json({ limit: '50kb' }));

  app.get(
    '/api/live/status',
    handle(async (_req, res) => {
      const body: LiveStatusDTO = {
        scheduler: options.scheduler ? await options.scheduler.summary() : null,
        replay: { enabled: !!options.replay, autoplay: env.replayAutoplay },
      };
      res.json(body);
    }),
  );
  app.use('/api/replay', replayRoutes(options.replay ?? null));
  app.use('/api', routes);
  app.use('/api', (_req: Request, res: Response) => {
    const body: ApiError = { error: { code: 'NOT_FOUND', message: 'Rota não encontrada.' } };
    res.status(404).json(body);
  });

  const dist = options.webDist;
  if (dist && existsSync(join(dist, 'index.html'))) {
    // arquivos com hash no nome nunca mudam: cache longo
    app.use(
      '/assets',
      express.static(join(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }),
    );
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    // qualquer outra rota é do React Router
    app.get('*', (_req, res) => {
      res.set('Cache-Control', 'no-cache').sendFile(join(dist, 'index.html'));
    });
  } else {
    app.use((_req: Request, res: Response) => {
      const body: ApiError = { error: { code: 'NOT_FOUND', message: 'Rota não encontrada.' } };
      res.status(404).json(body);
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      const body: ApiError = { error: { code: err.code, message: err.message } };
      res.status(err.status).json(body);
      return;
    }
    if ((err as { status?: number }).status === 404) {
      res.status(404).end();
      return;
    }
    console.error(err);
    const body: ApiError = { error: { code: 'INTERNAL_ERROR', message: 'Erro interno.' } };
    res.status(500).json(body);
  });

  return app;
}
