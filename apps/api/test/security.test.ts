/**
 * Segurança da borda HTTP (sem banco): limite de pedidos por IP, IP do
 * visitante atrás de proxy, cabeçalhos (helmet + CSP) e padrões seguros.
 */
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { io as connect, type Socket } from 'socket.io-client';
import { createApp } from '../src/app';
import { replayControlsEnabled, trustProxyHops } from '../src/config/env';
import { frameAncestors, inlineScriptHashes } from '../src/http/security';
import { clientIp, createRealtime } from '../src/realtime/socket';

const tight = { api: 5, media: 4, search: 3, minigames: 2, replay: 2 };

describe('limite de pedidos', () => {
  it('cota geral: depois do limite responde 429 no formato da API, com Retry-After', async () => {
    const app = createApp({ rateLimits: tight, trustProxy: 0 });
    for (let i = 0; i < 5; i++) expect((await request(app).get('/api/health')).status).toBe(200);
    const blocked = await request(app).get('/api/health');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(blocked.headers['ratelimit-policy']).toMatch(/q=5/);
  });

  it('minijogos, busca, mídia e replay têm cota própria (menor) e não gastam a geral', async () => {
    const app = createApp({ rateLimits: tight, trustProxy: 0 });
    // pedidos inválidos (400/503) não tocam no banco, mas contam na cota
    for (let i = 0; i < 2; i++)
      expect((await request(app).get('/api/minigames/matches?n=999')).status).toBe(400);
    expect((await request(app).get('/api/minigames/matches?n=999')).status).toBe(429);

    for (let i = 0; i < 3; i++)
      expect((await request(app).get('/api/search?q=a')).status).toBe(400);
    expect((await request(app).get('/api/search?q=a')).status).toBe(429);

    for (let i = 0; i < 4; i++)
      expect((await request(app).get('/api/media/teams/x.png')).status).toBe(400);
    expect((await request(app).get('/api/media/teams/x.png')).status).toBe(429);

    for (let i = 0; i < 2; i++)
      expect((await request(app).post('/api/replay/stop')).status).toBe(503);
    expect((await request(app).post('/api/replay/stop')).status).toBe(429);
    // GET /api/replay usa a cota geral, não a do POST
    expect((await request(app).get('/api/replay')).status).toBe(200);

    // nada disso gastou a cota geral (5): ainda sobram 4 pedidos
    for (let i = 0; i < 4; i++) expect((await request(app).get('/api/health')).status).toBe(200);
    expect((await request(app).get('/api/health')).status).toBe(429);
  }, 20_000);

  it('maiúsculas no caminho não fogem da cota própria (o Express não diferencia)', async () => {
    const app = createApp({ rateLimits: tight, trustProxy: 0 });
    expect((await request(app).get('/api/MINIGAMES/matches?n=999')).status).toBe(400);
    expect((await request(app).get('/api/Minigames/matches?n=999')).status).toBe(400);
    expect((await request(app).get('/api/minigames/matches?n=999')).status).toBe(429);
    for (let i = 0; i < 3; i++)
      expect((await request(app).get('/api/Search?q=a')).status).toBe(400);
    expect((await request(app).get('/api/SEARCH?q=a')).status).toBe(429);
    for (let i = 0; i < 2; i++)
      expect((await request(app).post('/api/REPLAY/stop')).status).toBe(503);
    expect((await request(app).post('/api/Replay/stop')).status).toBe(429);
    // e a cota geral continua inteira
    for (let i = 0; i < 5; i++) expect((await request(app).get('/api/health')).status).toBe(200);
  }, 20_000);

  it('X-Forwarded-For forjado não fura o limite (só o endereço posto pelo proxy conta)', async () => {
    const app = createApp({ rateLimits: tight, trustProxy: 1 });
    // o proxy acrescenta o IP real (203.0.113.9) à direita do que o cliente mandou
    const as = (forged: string) =>
      request(app).get('/api/health').set('X-Forwarded-For', `${forged}, 203.0.113.9`);
    for (let i = 0; i < 5; i++) expect((await as(`10.0.0.${i}`)).status).toBe(200);
    expect((await as('10.9.9.9')).status).toBe(429);
    // outro visitante (outro IP real) tem a sua cota
    const other = await request(app).get('/api/health').set('X-Forwarded-For', '198.51.100.7');
    expect(other.status).toBe(200);
  });

  it('cada instância do app tem a sua contagem; null desliga (só testes locais)', async () => {
    const app = createApp({ rateLimits: null, trustProxy: 0 });
    for (let i = 0; i < 20; i++) expect((await request(app).get('/api/health')).status).toBe(200);
  });
});

describe('IP do visitante atrás de proxy', () => {
  const req = (xff: string | undefined, remote = '10.1.1.1') => ({
    headers: xff === undefined ? {} : { 'x-forwarded-for': xff },
    socket: { remoteAddress: remote },
  });

  it('conta os proxies pela direita, como o Express', () => {
    expect(clientIp(req(undefined), 1)).toBe('10.1.1.1');
    expect(clientIp(req('203.0.113.9'), 0)).toBe('10.1.1.1');
    expect(clientIp(req('203.0.113.9'), 1)).toBe('203.0.113.9');
    expect(clientIp(req('6.6.6.6, 203.0.113.9'), 1)).toBe('203.0.113.9');
    expect(clientIp(req('6.6.6.6, 203.0.113.9, 172.70.1.1'), 2)).toBe('203.0.113.9');
    // menos endereços que proxies: fica com o mais à esquerda
    expect(clientIp(req('203.0.113.9'), 3)).toBe('203.0.113.9');
  });

  it('é o mesmo IP que o Express calcula (req.ip)', async () => {
    const express = (await import('express')).default;
    for (const hops of [0, 1, 2]) {
      const app = express();
      app.set('trust proxy', hops);
      app.get('/', (r, res) => {
        res.json({ express: r.ip, ours: clientIp(r, hops) });
      });
      const res = await request(app)
        .get('/')
        .set('X-Forwarded-For', '6.6.6.6, 203.0.113.9, 172.70.1.1');
      expect(res.body.ours).toBe(res.body.express);
    }
  });

  it('TRUST_PROXY: número de 0 a 5; padrão 1; "true" é recusado', () => {
    expect(trustProxyHops(undefined)).toBe(1);
    expect(trustProxyHops('')).toBe(1);
    expect(trustProxyHops('2')).toBe(2);
    expect(trustProxyHops('0')).toBe(0);
    expect(() => trustProxyHops('true')).toThrow(/TRUST_PROXY/);
    expect(() => trustProxyHops('9')).toThrow(/TRUST_PROXY/);
  });
});

describe('cabeçalhos de segurança', () => {
  const html = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8');

  it('hash do script de tema do index.html, igual ao que o navegador calcula', () => {
    const hashes = inlineScriptHashes(html);
    expect(hashes).toHaveLength(1); // o de tema; o main.tsx tem src
    const body = /<script>([\s\S]*?)<\/script>/.exec(html)![1];
    const expected = createHash('sha256').update(body, 'utf8').digest('base64');
    expect(hashes[0]).toBe(`'sha256-${expected}'`);
  });

  it('CSP, HSTS, nosniff e proteção contra iframe no site servido pela API', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'pf-dist-'));
    writeFileSync(join(dist, 'index.html'), html);
    const app = createApp({ webDist: dist, rateLimits: null });
    const res = await request(app).get('/clubes/1');
    expect(res.status).toBe(200);
    const csp = res.headers['content-security-policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain(`script-src 'self' ${inlineScriptHashes(html)[0]}`);
    expect(csp).toContain("img-src 'self' data: blob: https://media.api-sports.io");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).not.toContain('upgrade-insecure-requests'); // quebraria o http://localhost
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toMatch(/max-age=\d+/);
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('FRAME_ANCESTORS libera só origens http(s) específicas', () => {
    expect(frameAncestors(undefined)).toEqual(["'self'"]);
    expect(
      frameAncestors('https://fernandofki.github.io/portfolio, http://localhost:4000'),
    ).toEqual(["'self'", 'https://fernandofki.github.io', 'http://localhost:4000']);
    expect(() => frameAncestors('*')).toThrow();
    expect(() => frameAncestors('javascript:alert(1)')).toThrow();
  });
});

describe('replay', () => {
  it('controles para visitantes só com REPLAY_CONTROLS=true', () => {
    expect(replayControlsEnabled(undefined)).toBe(false);
    expect(replayControlsEnabled('')).toBe(false);
    expect(replayControlsEnabled('false')).toBe(false);
    expect(replayControlsEnabled('1')).toBe(false);
    expect(replayControlsEnabled('true')).toBe(true);
  });
});

describe('Socket.IO: conexões por IP', () => {
  let server: Server | null = null;
  const sockets: Socket[] = [];
  afterEach(async () => {
    sockets.splice(0).forEach((s) => s.disconnect());
    await new Promise<void>((r) => (server ? server.close(() => r()) : r()));
    server = null;
  });

  const open = (port: number, forwardedFor?: string) =>
    new Promise<'ok' | 'recusada'>((resolve) => {
      const s = connect(`http://127.0.0.1:${port}`, {
        transports: ['websocket'],
        reconnection: false,
        extraHeaders: forwardedFor ? { 'X-Forwarded-For': forwardedFor } : undefined,
      });
      sockets.push(s);
      s.on('connect', () => resolve('ok'));
      s.on('connect_error', () => resolve('recusada'));
    });

  it('recusa a partir do teto, mesmo trocando o X-Forwarded-For forjado; libera ao sair', async () => {
    server = createServer();
    createRealtime(server, '*', { maxPerIp: 3, trustProxy: 1 });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const { port } = server.address() as AddressInfo;
    const real = '203.0.113.9';
    for (let i = 0; i < 3; i++) expect(await open(port, `10.0.0.${i}, ${real}`)).toBe('ok');
    expect(await open(port, `10.0.0.99, ${real}`)).toBe('recusada');
    // outro visitante entra
    expect(await open(port, '198.51.100.7')).toBe('ok');
    // um sai: abre vaga
    sockets[0].disconnect();
    await new Promise((r) => setTimeout(r, 100));
    expect(await open(port, `10.0.0.5, ${real}`)).toBe('ok');
  });
});
