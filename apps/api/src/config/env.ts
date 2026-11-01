import 'dotenv/config';

export const env = {
  port: Number(process.env.PORT ?? 3333),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL ?? '',
  /** Conexões simultâneas com o banco. Planos gratuitos costumam limitar a poucas. */
  dbPoolSize: Number(process.env.DB_POOL_SIZE ?? 10),
  version: '0.3.0',
  production: process.env.NODE_ENV === 'production',
  /** "api-football" liga o agendador de jogos reais (exige plano pago para a temporada atual). */
  liveProvider: process.env.LIVE_PROVIDER ?? '',
  apiFootballKey: process.env.API_FOOTBALL_KEY ?? '',
  apiFootballMinIntervalMs: Number(process.env.API_FOOTBALL_MIN_INTERVAL_MS ?? 6500),
  liveIntervalMs: Number(process.env.LIVE_POLL_SECONDS ?? 30) * 1000,
  replayEnabled: process.env.REPLAY_ENABLED !== 'false',
  /** Replay em loop automático (bom para demo pública: sempre há um jogo "ao vivo"). */
  replayAutoplay: process.env.REPLAY_AUTOPLAY === 'true',
  /** Visitantes podem iniciar/parar replays. Desligue numa demo pública com autoplay. */
  replayControls: process.env.REPLAY_CONTROLS !== 'false',
  replaySpeed: Number(process.env.REPLAY_SPEED ?? 20),
  /** Pasta do build do frontend servida pela API em produção. */
  webDist: process.env.WEB_DIST ?? '',
};
