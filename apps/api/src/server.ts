import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { createApp } from './app';
import { env } from './config/env';
import { getDb } from './db/client';
import { ApiFootballClient } from './integrations/providers/api-football/client';
import { ApiFootballProvider } from './integrations/providers/api-football/provider';
import { LiveService } from './live/liveService';
import { deleteReplayMatches, ReplayManager } from './live/replayManager';
import { LiveScheduler } from './live/scheduler';
import { createRealtime, type LiveEmitter } from './realtime/socket';

async function main() {
  // O laço ao vivo precisa do Socket.IO, que precisa do servidor HTTP, que precisa do app.
  // Um emissor "atrasado" quebra esse ciclo.
  let emit: LiveEmitter = () => {};
  const lateEmit: LiveEmitter = (rooms, event, payload) => emit(rooms, event, payload);

  let replay: ReplayManager | null = null;
  let scheduler: LiveScheduler | null = null;

  if (env.databaseUrl) {
    const db = getDb();

    if (env.replayEnabled) {
      const removed = await deleteReplayMatches(db).catch(() => 0);
      if (removed) console.log(`[live] ${removed} partida(s) de replay antiga(s) removida(s)`);
      replay = new ReplayManager(db, new LiveService(db, lateEmit), {
        controls: env.replayControls,
      });
    }

    if (env.liveProvider === 'api-football') {
      if (!env.apiFootballKey) {
        console.warn(
          '[agenda] LIVE_PROVIDER=api-football sem API_FOOTBALL_KEY; agendador desligado',
        );
      } else {
        const client = new ApiFootballClient({
          key: env.apiFootballKey,
          minIntervalMs: env.apiFootballMinIntervalMs,
          log: () => {},
        });
        const provider = new ApiFootballProvider(client, (w) => console.warn(`[agenda] ${w}`));
        scheduler = new LiveScheduler(db, provider, new LiveService(db, lateEmit, provider.name), {
          intervals: {
            liveMs: env.liveIntervalMs,
            upcomingMs: 10 * 60_000,
            cooldownMs: 15 * 60_000,
            scheduledMs: 24 * 60 * 60_000,
          },
        });
      }
    }
  } else {
    console.warn('[api] DATABASE_URL não definido: só /api/health responde');
  }

  const webDist = env.webDist ? resolve(env.webDist) : null;
  const http = createServer(createApp({ replay, scheduler, webDist }));
  emit = createRealtime(http, env.corsOrigin, {
    maxPerIp: env.socketMaxPerIp,
    trustProxy: env.trustProxy,
  }).emit;

  http.listen(env.port, () => {
    console.log(`[api] rodando em http://localhost:${env.port}/api/health`);
    if (webDist) console.log(`[web] servindo o frontend de ${webDist}`);
    if (replay) {
      console.log('[live] modo replay disponível em /api/replay');
      if (env.replayAutoplay) {
        replay.startAutoplay(env.replaySpeed);
        console.log(`[live] replay contínuo a ${env.replaySpeed}×`);
      }
    }
    if (scheduler) {
      scheduler.start();
      console.log('[agenda] agendador de jogos reais ligado (API-Football)');
    }
  });

  const shutdown = () => {
    scheduler?.stop();
    http.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
