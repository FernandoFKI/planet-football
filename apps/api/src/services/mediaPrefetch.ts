import { isNotNull } from 'drizzle-orm';
import type { Db } from '../db/client';
import { clubs, competitions } from '../db/schema';
import { getMedia, isCached, type MediaKind } from './media.service';

const ID_IN_URL = /\/football\/(teams|leagues)\/(\d+)\.png$/;

/**
 * Baixa para o cache local os escudos dos clubes e os logos das competições do
 * banco. Pula o que já está no disco. Poucas conexões por vez, para não forçar a CDN.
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
  log(
    `  → imagens: ${ok} baixadas, ${cached} já no cache` +
      (failed.length ? `, ${failed.length} sem resposta (${failed.slice(0, 5).join(', ')})` : '') +
      (unknown ? `, ${unknown} com logo_url fora do padrão da CDN (ignorados)` : ''),
  );
  return { downloaded: ok, cached, unknown, failed };
}
