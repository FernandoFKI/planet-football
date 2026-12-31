/**
 * Cache local de escudos, logos e fotos. Na primeira vez a imagem é baixada do
 * provedor; depois é servida do disco (apps/api/.cache/media).
 * Só aceita caminhos conhecidos — nunca vira um proxy aberto.
 *
 * Para os escudos aparecerem mesmo quando a CDN do provedor oscila:
 * - se o DNS da rede bloquear a CDN, resolve o nome por DNS públicos;
 * - aceita a imagem pelo conteúdo (alguns hosts mandam content-type genérico);
 * - lembra das falhas por alguns minutos (não martela a CDN a cada visita);
 * - só baixa imagens raster (PNG, JPEG, GIF, WebP) de até 2 MB, poucas por vez;
 * - a rota só pede ids que existem no banco (repositories/media.repository.ts);
 * - `npm run media:prefetch` baixa tudo de uma vez (a importação já faz isso no fim).
 */
import { Resolver } from 'node:dns/promises';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { request } from 'node:https';
import type { LookupFunction } from 'node:net';
import { join } from 'node:path';
import sharp from 'sharp';
import { LruTtl } from './ttlCache';

const CACHE_DIR = join(process.cwd(), '.cache', 'media');
// Aceita os antigos media-1..3 só para reconhecer URLs já gravadas no banco.
const PROVIDER_MEDIA =
  /^https:\/\/media(?:-\d)?\.api-sports\.io\/football\/(teams|leagues|players)\/(\d+)\.png$/;

/** Hosts da CDN da API-Football, na ordem de tentativa (media-1..3 não existem mais). */
export const MEDIA_HOSTS = ['https://media.api-sports.io'];

export const MEDIA_KINDS = ['teams', 'leagues', 'players'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

/** URL do provedor → caminho servido pela nossa API (ou a própria URL, se não for conhecida). */
export function localMediaUrl(url: string | null): string | null {
  if (!url) return null;
  const m = PROVIDER_MEDIA.exec(url);
  return m ? `/api/media/${m[1]}/${m[2]}.png` : url;
}

/**
 * Foto do jogador: a gravada no banco ou, para jogadores da API-Football, a do
 * padrão público do provedor pelo ID dele (não gasta chamada da API). Se a foto
 * não existir, a rota de mídia responde 404 e o site mostra a camisa no lugar.
 */
export function playerPhotoUrl(provider: string, externalId: string, stored: string | null) {
  if (stored) return localMediaUrl(stored);
  return provider === 'api-football' && /^\d+$/.test(externalId)
    ? `/api/media/players/${externalId}.png`
    : null;
}

export type ImageType = 'png' | 'jpeg' | 'gif' | 'webp' | 'svg';

/** Descobre o formato pelos primeiros bytes; `null` se não for imagem (ex.: página de erro em HTML). */
export function sniffImage(buf: Buffer): ImageType | null {
  if (buf.length < 8) return null;
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.toString('ascii', 0, 4) === 'GIF8') return 'gif';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP')
    return 'webp';
  const head = buf.toString('utf8', 0, Math.min(buf.length, 256)).trimStart();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return 'svg';
  return null;
}

export const CONTENT_TYPE: Record<ImageType, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

/** Resultado de uma tentativa de download, para diagnóstico (`npm run media:check`). */
export interface FetchAttempt {
  url: string;
  ok: boolean;
  status?: number;
  contentType?: string | null;
  bytes?: number;
  error?: string;
  /** Servidor DNS público usado quando o DNS do sistema não achou o host. */
  dns?: string;
  ms: number;
}

const HEADERS = {
  // Alguns CDNs recusam clientes sem identificação de navegador.
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36 PlanetFootball/1.0',
  Accept: 'image/avif,image/webp,image/png,image/svg+xml,image/*;q=0.8,*/*;q=0.5',
};

/**
 * DNS públicos para quando o DNS da rede (roteador, operadora) bloqueia a CDN de
 * imagens: alguns provedores respondem "domínio não existe" para media.api-sports.io
 * enquanto o 1.1.1.1 resolve normal. `MEDIA_DNS=off` desliga; também aceita outra lista.
 */
export function publicDnsServers(env = process.env.MEDIA_DNS): string[] {
  if (env?.trim().toLowerCase() === 'off') return [];
  const list = (env ?? '1.1.1.1,8.8.8.8')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return list;
}

/** Função de lookup que pergunta direto aos DNS públicos (só IPv4, o caminho mais simples). */
export function publicLookup(servers: string[]): LookupFunction {
  const resolver = new Resolver({ timeout: 3000, tries: 2 });
  resolver.setServers(servers);
  return (hostname, options, callback) => {
    resolver
      .resolve4(hostname)
      .then((ips) => {
        if (!ips.length) throw Object.assign(new Error('sem endereço'), { code: 'ENOTFOUND' });
        if (options.all)
          callback(
            null,
            ips.map((address) => ({ address, family: 4 })),
          );
        else callback(null, ips[0], 4);
      })
      .catch((err: NodeJS.ErrnoException) => callback(err, '', 4));
  };
}

/** GET por HTTPS resolvendo o nome com os DNS públicos. */
function getViaPublicDns(url: string, servers: string[], timeoutMs: number) {
  return new Promise<{ status: number; contentType: string | null; body: Buffer }>(
    (resolve, reject) => {
      const req = request(
        url,
        { headers: HEADERS, lookup: publicLookup(servers), timeout: timeoutMs },
        (res) => {
          const chunks: Buffer[] = [];
          let total = 0;
          if (Number(res.headers['content-length'] ?? 0) > MAX_MEDIA_BYTES) {
            req.destroy(new TooLarge());
            return;
          }
          res.on('data', (c: Buffer) => {
            total += c.length;
            if (total > MAX_MEDIA_BYTES) req.destroy(new TooLarge());
            else chunks.push(c);
          });
          res.on('end', () =>
            resolve({
              status: res.statusCode ?? 0,
              contentType: (res.headers['content-type'] as string | undefined) ?? null,
              body: Buffer.concat(chunks),
            }),
          );
          res.on('error', reject);
        },
      );
      req.on('timeout', () => req.destroy(new Error('timeout')));
      req.on('error', reject);
      req.end();
    },
  );
}

const DNS_FAILURE = /ENOTFOUND|EAI_AGAIN/;

/** Maior imagem aceita da CDN (escudos e fotos têm de 5 a 100 KB). */
export const MAX_MEDIA_BYTES = 2 * 1024 * 1024;

/** Formatos aceitos do provedor: SVG fica de fora (pode levar script e vem do nosso endereço). */
const RASTER: ReadonlySet<ImageType> = new Set(['png', 'jpeg', 'gif', 'webp']);

/**
 * O content-type anunciado pode ser de imagem? Aceita image/* (menos SVG) e os
 * genéricos que alguns hosts mandam; o conteúdo ainda é conferido pelos bytes.
 */
export function acceptableContentType(contentType: string | null): boolean {
  if (!contentType) return true;
  const type = contentType.split(';')[0].trim().toLowerCase();
  if (type === 'image/svg+xml') return false;
  return (
    type.startsWith('image/') ||
    type === 'application/octet-stream' ||
    type === 'binary/octet-stream'
  );
}

class TooLarge extends Error {
  constructor() {
    super(`maior que ${MAX_MEDIA_BYTES} bytes`);
  }
}

/** Lê o corpo da resposta, parando assim que passar do limite. */
async function readCapped(res: globalThis.Response, max = MAX_MEDIA_BYTES): Promise<Buffer> {
  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > max) {
    await res.body?.cancel().catch(() => {});
    throw new TooLarge();
  }
  if (!res.body) return Buffer.alloc(0);
  const chunks: Buffer[] = [];
  let total = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => {});
      throw new TooLarge();
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

/** Baixa de um host; devolve a imagem ou o motivo da falha. */
export async function fetchFromHost(
  host: string,
  kind: MediaKind,
  id: string,
  timeoutMs = 5000,
): Promise<{ image: Buffer | null; attempt: FetchAttempt }> {
  const url = `${host}/football/${kind}/${id}.png`;
  const started = Date.now();
  const done = (
    status: number,
    contentType: string | null,
    buf: Buffer,
    dns?: string,
  ): { image: Buffer | null; attempt: FetchAttempt } => {
    const attempt: FetchAttempt = {
      url,
      ok: false,
      status,
      contentType,
      bytes: buf.length,
      dns,
      ms: Date.now() - started,
    };
    if (status < 200 || status >= 300) return { image: null, attempt };
    if (!acceptableContentType(contentType))
      return { image: null, attempt: { ...attempt, error: `tipo ${contentType} recusado` } };
    const type = sniffImage(buf);
    if (!type || !RASTER.has(type))
      return {
        image: null,
        attempt: { ...attempt, error: type ? `${type} recusado` : 'não é imagem' },
      };
    return { image: buf, attempt: { ...attempt, ok: true } };
  };

  try {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(timeoutMs) });
    const contentType = res.headers.get('content-type');
    if (res.status < 200 || res.status >= 300 || !acceptableContentType(contentType)) {
      await res.body?.cancel().catch(() => {});
      return done(res.status, contentType, Buffer.alloc(0));
    }
    return done(res.status, contentType, await readCapped(res));
  } catch (e) {
    const error = describeError(e);
    const servers = publicDnsServers();
    // O DNS do sistema não achou o host: tenta perguntando a um DNS público.
    if (!(e instanceof TooLarge) && DNS_FAILURE.test(error) && servers.length) {
      try {
        const r = await getViaPublicDns(url, servers, timeoutMs);
        return done(r.status, r.contentType, r.body, servers[0]);
      } catch (e2) {
        return {
          image: null,
          attempt: {
            url,
            ok: false,
            error: `${error}; via DNS ${servers.join('/')}: ${describeError(e2)}`,
            ms: Date.now() - started,
          },
        };
      }
    }
    return { image: null, attempt: { url, ok: false, error, ms: Date.now() - started } };
  }
}

/** "fetch failed" sozinho não diz nada: mostra o código de rede (ENOTFOUND, ECONNRESET...). */
function describeError(e: unknown) {
  const err = e as Error & { code?: string; cause?: { code?: string; message?: string } };
  const cause = err.cause?.code ?? err.cause?.message;
  if (cause) return `${err.message} (${cause})`;
  return err.code && !err.message.includes(err.code) ? `${err.message} (${err.code})` : err.message;
}

/** Arquivo do cache, lido sem travar o servidor; null se ainda não existe. */
async function readCached(file: string): Promise<Buffer | null> {
  try {
    return await readFile(file);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}

const FAILURE_TTL_MS = 10 * 60 * 1000;
/** Ids que falharam há pouco: no máximo 5 mil, cada um esquecido em 10 min. */
const failures = new LruTtl<string, true>(5000, FAILURE_TTL_MS);
const inFlight = new Map<string, Promise<Buffer | null>>();
let loggedFailures = 0;

/** Downloads da CDN ao mesmo tempo, e quantos podem esperar a vez. */
export const MAX_DOWNLOADS = 4;
const MAX_WAITING = 64;
let active = 0;
const waiting: (() => void)[] = [];

/** Vaga para baixar; `false` se a fila já está cheia (a rota responde 404 sem cache). */
async function acquireDownload(): Promise<boolean> {
  if (active < MAX_DOWNLOADS) {
    active++;
    return true;
  }
  if (waiting.length >= MAX_WAITING) return false;
  await new Promise<void>((resolve) => waiting.push(resolve));
  return true;
}

function releaseDownload() {
  const next = waiting.shift();
  if (next) next();
  else active--;
}

/** Só para testes: quantos downloads estão em curso e na fila. */
export const downloadSlots = () => ({ active, waiting: waiting.length });

/** Imagem do cache ou baixada agora; `null` se nenhum host entregou. */
export async function getMedia(kind: MediaKind, id: string): Promise<Buffer | null> {
  const file = join(CACHE_DIR, kind, `${id}.png`);
  const cached = await readCached(file);
  if (cached) return cached;

  const key = `${kind}/${id}`;
  if (failures.has(key)) return null;

  if (!inFlight.has(key)) {
    const job = (async () => {
      if (!(await acquireDownload())) return null;
      try {
        const attempts: FetchAttempt[] = [];
        for (const host of MEDIA_HOSTS) {
          const { image, attempt } = await fetchFromHost(host, kind, id);
          attempts.push(attempt);
          if (image) {
            mkdirSync(join(CACHE_DIR, kind), { recursive: true });
            writeFileSync(file, image);
            failures.delete(key);
            return image;
          }
          // 404 num host costuma valer para todos; tempo esgotado indica rede lenta: não insiste
          if (attempt.status === 404 || /timeout|aborted/i.test(attempt.error ?? '')) break;
        }
        failures.set(key, true);
        if (loggedFailures++ < 5) {
          const why = attempts
            .map((a) => `${new URL(a.url).host}: ${a.status ?? a.error}`)
            .join(', ');
          console.warn(
            `[media] sem imagem para ${key} (${why}). Rode "npm run media:check -w @pf/api" para diagnosticar.`,
          );
        }
        return null;
      } finally {
        releaseDownload();
      }
    })().finally(() => inFlight.delete(key));
    inFlight.set(key, job);
  }
  return inFlight.get(key)!;
}

/** Já está no disco? (usado pelo prefetch para pular o que existe) */
export const isCached = (kind: MediaKind, id: string) =>
  existsSync(join(CACHE_DIR, kind, `${id}.png`));

/**
 * Lados (px) das versões pequenas em WebP. Lista fechada: a rota não redimensiona
 * para qualquer tamanho pedido (não vira um redimensionador aberto).
 */
export const MEDIA_SIZES = [32, 64, 128] as const;
export type MediaSize = (typeof MEDIA_SIZES)[number];

const variantFile = (kind: MediaKind, id: string, size: MediaSize) =>
  join(CACHE_DIR, kind, `${id}@${size}.webp`);

/** Original → quadrado `size`×`size` em WebP, sem cortar (sobra transparente). */
export async function toWebp(original: Buffer, size: MediaSize): Promise<Buffer> {
  // teto de pixels: uma imagem pequena no disco pode descomprimir para gigabytes
  return sharp(original, { limitInputPixels: 4096 * 4096 })
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 82, alphaQuality: 90, effort: 4 })
    .toBuffer();
}

const variantsInFlight = new Map<string, Promise<Buffer | null>>();

/**
 * Versão pequena (WebP) do cache, ou gerada agora a partir do original e gravada
 * em `.cache/media/<kind>/<id>@<size>.webp`. `null` se nem o original existir;
 * se o original não puder ser convertido, devolve `null` também (a rota serve o PNG).
 */
export async function getMediaVariant(
  kind: MediaKind,
  id: string,
  size: MediaSize,
): Promise<Buffer | null> {
  const file = variantFile(kind, id, size);
  const cached = await readCached(file);
  if (cached) return cached;
  const key = `${kind}/${id}@${size}`;
  if (!variantsInFlight.has(key)) {
    const job = (async () => {
      try {
        const original = await getMedia(kind, id);
        if (!original) return null;
        const webp = await toWebp(original, size).catch(() => null);
        if (webp) {
          mkdirSync(join(CACHE_DIR, kind), { recursive: true });
          writeFileSync(file, webp);
        }
        return webp;
      } finally {
        variantsInFlight.delete(key);
      }
    })();
    variantsInFlight.set(key, job);
  }
  return variantsInFlight.get(key)!;
}

export const isVariantCached = (kind: MediaKind, id: string, size: MediaSize) =>
  existsSync(variantFile(kind, id, size));

/** Só para testes. */
export function resetMediaFailures() {
  failures.clear();
  loggedFailures = 0;
}
