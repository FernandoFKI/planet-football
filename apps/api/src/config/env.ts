import 'dotenv/config';

/**
 * Banco novo durante uma migração de hospedagem: `--target new` na linha de
 * comando (ou DB_TARGET=new) usa NEW_DATABASE_URL só naquele processo, sem
 * mexer no .env. Ex.: npm run db:migrate -w @pf/api -- --target new
 */
export function useNewDatabase(argv = process.argv, vars = process.env) {
  const i = argv.indexOf('--target');
  return vars.DB_TARGET === 'new' || (i > -1 && argv[i + 1] === 'new');
}

function databaseUrl() {
  if (!useNewDatabase()) return process.env.DATABASE_URL ?? '';
  if (!process.env.NEW_DATABASE_URL)
    throw new Error(
      'Pediu o banco novo (--target new), mas falta NEW_DATABASE_URL no apps/api/.env',
    );
  return process.env.NEW_DATABASE_URL;
}

/**
 * Quantos proxies ficam entre a internet e a API (Express "trust proxy"). Com o
 * número certo, `req.ip` é o IP do visitante e um X-Forwarded-For forjado não
 * passa. 0 = sem proxy (acesso direto); `true` não é aceito, porque deixaria
 * qualquer um escolher o próprio IP e furar o limite de pedidos.
 */
export function trustProxyHops(value = process.env.TRUST_PROXY): number {
  if (value === undefined || value.trim() === '') return 1;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 5)
    throw new Error(`TRUST_PROXY deve ser um número de 0 a 5 (recebido: "${value}")`);
  return n;
}

/**
 * Controles do replay (iniciar e parar) para visitantes: só com
 * REPLAY_CONTROLS=true. Sem a variável ficam desligados, para que nenhum deploy
 * esquecido deixe qualquer pessoa parar a demonstração de todo mundo.
 */
export const replayControlsEnabled = (value: string | undefined): boolean => value === 'true';

export const env = {
  port: Number(process.env.PORT ?? 3333),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  databaseUrl: databaseUrl(),
  /** Conexão com TLS. Automático no TiDB Cloud (*.tidbcloud.com), que exige TLS. */
  databaseSsl: process.env.DATABASE_SSL === 'true',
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
  /** Visitantes podem iniciar/parar replays: só com REPLAY_CONTROLS=true (desligado por padrão). */
  replayControls: replayControlsEnabled(process.env.REPLAY_CONTROLS),
  replaySpeed: Number(process.env.REPLAY_SPEED ?? 20),
  /** Proxies na frente da API (TRUST_PROXY); 1 por padrão. */
  trustProxy: trustProxyHops(),
  /** Limite de pedidos por IP. RATE_LIMIT=off só para testes locais de ponta a ponta. */
  rateLimit: process.env.RATE_LIMIT !== 'off',
  /** Conexões Socket.IO simultâneas por IP. */
  socketMaxPerIp: Number(process.env.SOCKET_MAX_PER_IP ?? 20),
  /** Pasta do build do frontend servida pela API em produção. */
  webDist: process.env.WEB_DIST ?? '',
};
