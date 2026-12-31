/**
 * Quais imagens a rota /api/media pode baixar: só as que o banco conhece.
 * Sem isso, quem varresse ids faria a API baixar e guardar no disco qualquer
 * imagem da CDN do provedor (há centenas de milhares de jogadores lá).
 */
import { and, eq, inArray, or } from 'drizzle-orm';
import type { Db } from '../db/client';
import { clubs, competitions, players } from '../db/schema';
import { MEDIA_HOSTS, type MediaKind } from '../services/media.service';
import { LruTtl } from '../services/ttlCache';

const PROVIDER = 'api-football';
/** Hosts antigos (media-1..3) continuam valendo para URLs já gravadas no banco. */
const ALL_HOSTS = [...MEDIA_HOSTS, ...[1, 2, 3].map((n) => `https://media-${n}.api-sports.io`)];

/** URLs que o banco pode ter gravado para esta imagem. */
export const providerUrls = (kind: MediaKind, id: string) =>
  ALL_HOSTS.map((h) => `${h}/football/${kind}/${id}.png`);

/** Respostas guardadas por 10 min (até 5 mil ids): uma varredura não vira uma consulta por id. */
const known = new LruTtl<string, boolean>(5000, 10 * 60_000);

/**
 * O id existe no banco? Clube (escudo), competição (logo) ou jogador (foto
 * gravada ou, para jogadores da API-Football, a foto pelo id do provedor).
 */
export async function isKnownMedia(db: Db, kind: MediaKind, id: string): Promise<boolean> {
  const key = `${kind}/${id}`;
  const hit = known.get(key);
  if (hit !== undefined) return hit;

  const urls = providerUrls(kind, id);
  const table = kind === 'teams' ? clubs : kind === 'leagues' ? competitions : players;
  const urlColumn =
    kind === 'teams' ? clubs.logoUrl : kind === 'leagues' ? competitions.logoUrl : players.photoUrl;
  const [row] = await db
    .select({ id: table.id })
    .from(table)
    .where(
      or(and(eq(table.provider, PROVIDER), eq(table.externalId, id)), inArray(urlColumn, urls)),
    )
    .limit(1);
  const ok = !!row;
  known.set(key, ok);
  return ok;
}

/** Só para testes. */
export function resetKnownMedia() {
  known.clear();
}
