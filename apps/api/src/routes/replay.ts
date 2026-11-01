import { Router } from 'express';
import { z } from 'zod';
import { AppError, handle, parse } from '../http/errors';
import type { ReplayManager } from '../live/replayManager';

/** Controle do replay (somente desenvolvimento e demonstração). */
export function replayRoutes(replay: ReplayManager | null) {
  const r = Router();
  const need = () => {
    if (!replay) throw new AppError(503, 'REPLAY_DISABLED', 'O modo replay está desligado.');
    if (!replay.controls) {
      throw new AppError(403, 'REPLAY_LOCKED', 'Nesta demonstração o replay roda sozinho.');
    }
    return replay;
  };

  r.get(
    '/',
    handle(async (_req, res) => {
      res.json(
        replay ? await replay.status() : { available: false, running: null, recordings: [] },
      );
    }),
  );

  r.post(
    '/start',
    handle(async (req, res) => {
      const body = parse(
        z.object({
          recordingId: z.string().regex(/^\d{1,12}$/),
          speed: z.coerce.number().int().min(1).max(120).default(20),
          varDemo: z.boolean().default(false),
        }),
        req.body ?? {},
      );
      const matchId = await need().start(body.recordingId, body.speed, body.varDemo);
      if (!matchId) throw new AppError(404, 'NOT_FOUND', 'Gravação não encontrada.');
      res.status(201).json({ matchId });
    }),
  );

  r.post(
    '/stop',
    handle(async (_req, res) => {
      await need().stop();
      res.status(204).end();
    }),
  );

  return r;
}
