import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  acceptableContentType,
  fetchFromHost,
  localMediaUrl,
  MAX_MEDIA_BYTES,
  playerPhotoUrl,
  sniffImage,
  toWebp,
} from '../src/services/media.service';

describe('cache de mídia', () => {
  it('reescreve URLs da CDN do provedor (inclusive os hosts numerados)', () => {
    expect(localMediaUrl('https://media.api-sports.io/football/teams/133.png')).toBe(
      '/api/media/teams/133.png',
    );
    expect(localMediaUrl('https://media-2.api-sports.io/football/leagues/71.png')).toBe(
      '/api/media/leagues/71.png',
    );
    expect(localMediaUrl('https://outro.site/x.png')).toBe('https://outro.site/x.png');
  });

  it('reconhece imagem pelo conteúdo e recusa página de erro', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    expect(sniffImage(png)).toBe('png');
    expect(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBe('svg');
    expect(sniffImage(Buffer.from('<!doctype html><title>403</title>'))).toBeNull();
  });

  it('foto do jogador pelo ID do provedor', () => {
    expect(playerPhotoUrl('api-football', '1100', null)).toBe('/api/media/players/1100.png');
    expect(playerPhotoUrl('outro', '1100', null)).toBeNull();
  });
});

describe('versões pequenas (sharp)', () => {
  it('converte para WebP quadrado sem cortar', async () => {
    const png = await sharp({
      create: {
        width: 200,
        height: 100,
        channels: 4,
        background: { r: 200, g: 0, b: 0, alpha: 1 },
      },
    })
      .png()
      .toBuffer();
    const webp = await toWebp(png, 64);
    expect(sniffImage(webp)).toBe('webp');
    const meta = await sharp(webp).metadata();
    expect([meta.width, meta.height]).toEqual([64, 64]);
    expect(meta.hasAlpha).toBe(true);
  });
});

describe('download da CDN: tipo e tamanho conferidos', () => {
  let server: Server;
  let host = '';
  let png: Buffer;
  beforeAll(async () => {
    png = await sharp({
      create: { width: 8, height: 8, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } },
    })
      .png()
      .toBuffer();
    server = createServer((req, res) => {
      const id = /(\d+)\.png$/.exec(req.url ?? '')?.[1];
      if (id === '1') res.writeHead(200, { 'Content-Type': 'image/png' }).end(png);
      else if (id === '2')
        res.writeHead(200, { 'Content-Type': 'application/octet-stream' }).end(png);
      else if (id === '3') res.writeHead(200, { 'Content-Type': 'text/html' }).end(png);
      else if (id === '4')
        res
          .writeHead(200, { 'Content-Type': 'image/svg+xml' })
          .end('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
      else if (id === '5') {
        // grande e sem Content-Length: corta no meio da leitura
        res.writeHead(200, { 'Content-Type': 'image/png', 'Transfer-Encoding': 'chunked' });
        res.write(png);
        const chunk = Buffer.alloc(256 * 1024);
        let sent = 0;
        const push = () => {
          while (sent < MAX_MEDIA_BYTES * 2 && res.write(chunk)) sent += chunk.length;
          if (sent < MAX_MEDIA_BYTES * 2) res.once('drain', push);
          else res.end();
        };
        res.on('error', () => {});
        push();
      } else if (id === '6')
        res
          .writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': MAX_MEDIA_BYTES + 1 })
          .end();
      else if (id === '7') res.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end(png);
      else res.writeHead(404).end();
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    host = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it('aceita PNG com image/* ou content-type genérico', async () => {
    expect((await fetchFromHost(host, 'teams', '1')).image?.equals(png)).toBe(true);
    expect((await fetchFromHost(host, 'teams', '2')).image).not.toBeNull();
  });

  it('recusa HTML, SVG (pode levar script) e imagem acima de 2 MB', async () => {
    for (const id of ['3', '4', '5', '6', '7']) {
      const { image, attempt } = await fetchFromHost(host, 'teams', id);
      expect(image, id).toBeNull();
      expect(attempt.ok).toBe(false);
    }
    expect((await fetchFromHost(host, 'teams', '5')).attempt.error).toMatch(/maior que/);
    expect((await fetchFromHost(host, 'teams', '404')).attempt.status).toBe(404);
  });

  it('content-type anunciado', () => {
    expect(acceptableContentType(null)).toBe(true);
    expect(acceptableContentType('image/png')).toBe(true);
    expect(acceptableContentType('image/webp; charset=binary')).toBe(true);
    expect(acceptableContentType('binary/octet-stream')).toBe(true);
    expect(acceptableContentType('text/html; charset=utf-8')).toBe(false);
    expect(acceptableContentType('image/svg+xml')).toBe(false);
    expect(acceptableContentType('application/json')).toBe(false);
  });
});
