import { isNotNull } from 'drizzle-orm';
import type { Db } from '../db/client';
import { clubs, competitions } from '../db/schema';
import {
  getMedia,
  getMediaVariant,
  isCached,
  isVariantCached,
  MEDIA_SIZES,
  type MediaKind,
} from './media.service';

const ID_IN_URL = /\/football\/(teams|leagues)\/(\d+)\.png$/;

/**
 * Baixa para o cache local os escudos dos clubes e os logos das competições do
 * banco, e gera as versões pequenas em WebP (32/64/128 px) que o site usa. Pula o
 * que já está no disco. Poucas conexões por vez, para não forçar a CDN.
 */
export async function prefetchMedia(db: Db, log: (m: string) => void = console.log) {
  const rows = [
    ...(await db.select({ url: clubs.logoUrl }).from(clubs).where(isNotNull(clubs.logoUrl))),
    ...(await db
      .select({ url: competitions.logoUrl })
      .from(competitions)
      .where(isNotNull(competitions.logoUrl))),
  ];
  const known = rows
    .map((r) => ID_IN_URL.exec(r.url ?? ''))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ kind: m[1] as MediaKind, id: m[2] }));
  const jobs = known.filter((j) => !isCached(j.kind, j.id));
  const cached = known.length - jobs.length;
  const unknown = rows.length - known.length;

  let ok = 0;
  const failed: string[] = [];
  const queue = [...jobs];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let j = queue.shift(); j; j = queue.shift()) {
        if (await getMedia(j.kind, j.id)) ok++;
        else failed.push(`${j.kind}/${j.id}`);
      }
    }),
  );
  // Versões pequenas de tudo o que tem original no disco (as novas e as que já estavam).
  let variants = 0;
  for (const j of known) {
    if (!isCached(j.kind, j.id)) continue;
    for (const size of MEDIA_SIZES) {
      if (isVariantCached(j.kind, j.id, size)) continue;
      if (await getMediaVariant(j.kind, j.id, size)) variants++;
    }
  }

  log(
    `  → imagens: ${ok} baixadas, ${cached} já no cache, ${variants} versões WebP geradas` +
      (failed.length ? `, ${failed.length} sem resposta (${failed.slice(0, 5).join(', ')})` : '') +
      (unknown ? `, ${unknown} com logo_url fora do padrão da CDN (ignorados)` : ''),
  );
  return { downloaded: ok, cached, variants, unknown, failed };
}
