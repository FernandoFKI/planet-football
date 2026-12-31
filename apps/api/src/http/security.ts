/**
 * Cabeçalhos de segurança (helmet) com uma CSP feita para este site:
 * - scripts só do próprio endereço, mais o script de tema embutido no
 *   index.html, liberado pelo hash (calculado do build, então continua valendo
 *   se o script mudar);
 * - imagens do próprio endereço, `data:`/`blob:` (texturas do 3D) e da CDN de
 *   escudos usada quando o cache da API falha;
 * - conexões (fetch, Socket.IO) só com o próprio endereço;
 * - workers de `blob:` (carregadores do three.js);
 * - não pode ser embutido em iframe de outro site (FRAME_ANCESTORS libera
 *   endereços específicos, ex.: o portfólio do João).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RequestHandler } from 'express';
import helmet from 'helmet';
import { MEDIA_HOSTS } from '../services/media.service';

/** Hashes ('sha256-…') dos <script> embutidos (sem `src`) de um HTML. */
export function inlineScriptHashes(html: string): string[] {
  const hashes: string[] = [];
  const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const attrs = m[1] ?? '';
    if (/\ssrc\s*=/i.test(attrs) || !m[2].trim()) continue;
    hashes.push(`'sha256-${createHash('sha256').update(m[2], 'utf8').digest('base64')}'`);
  }
  return hashes;
}

/** Origens aceitas em frame-ancestors: lista separada por espaço ou vírgula, só http(s). */
export function frameAncestors(value = process.env.FRAME_ANCESTORS): string[] {
  const extra = (value ?? '')
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const u = new URL(s); // lança com valor inválido: melhor falhar ao subir que abrir tudo
      if (u.protocol !== 'https:' && u.protocol !== 'http:')
        throw new Error(`FRAME_ANCESTORS aceita só endereços http(s): ${s}`);
      return u.origin;
    });
  return ["'self'", ...extra];
}

export function securityHeaders(webDist?: string | null): RequestHandler {
  const ancestors = frameAncestors();
  const indexFile = webDist ? join(webDist, 'index.html') : null;
  const scriptHashes =
    indexFile && existsSync(indexFile) ? inlineScriptHashes(readFileSync(indexFile, 'utf8')) : [];

  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        'default-src': ["'self'"],
        'base-uri': ["'self'"],
        'object-src': ["'none'"],
        'script-src': ["'self'", ...scriptHashes],
        'script-src-attr': ["'none'"],
        // atributos style do React e <style> de bibliotecas do 3D (drei); sem script
        'style-src': ["'self'", "'unsafe-inline'"],
        'img-src': ["'self'", 'data:', 'blob:', ...MEDIA_HOSTS],
        'font-src': ["'self'", 'data:'],
        'connect-src': ["'self'"],
        'worker-src': ["'self'", 'blob:'],
        'manifest-src': ["'self'"],
        'form-action': ["'self'"],
        'frame-ancestors': ancestors,
      },
    },
    // os escudos vêm da CDN quando o cache falha: COEP bloquearia essas imagens
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    // navegadores antigos só entendem X-Frame-Options, que não aceita lista: com
    // FRAME_ANCESTORS definido, quem decide é o frame-ancestors da CSP
    xFrameOptions: ancestors.length > 1 ? false : { action: 'sameorigin' },
  });
}
