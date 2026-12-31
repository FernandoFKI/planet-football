/**
 * Controle do replay (ARCHITECTURE.md §12): lista gravações, inicia e para.
 * As partidas de replay usam external_id "replay-…" e são apagadas ao
 * iniciar outro replay, ao parar e ao subir o servidor.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { eq, inArray, like } from 'drizzle-orm';
import type { ReplayRecordingDTO, ReplayStatusDTO } from '@pf/shared';
import type { Db } from '../db/client';
import * as t from '../db/schema';
import { normalizeName } from '../ingestion/location';
import { CLUB_OVERRIDES } from '../integrations/catalog/clubs';
import { REPLAY_PREFIX, ReplayProvider } from '../integrations/providers/replay/ReplayProvider';
import type { LiveService } from './liveService';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any;

const BUILT_IN = new URL('../../test/fixtures/api-football/fixture-1180459.json', import.meta.url);
const CACHE_DIR = join(process.cwd(), 'replays', 'raw', 'cache');
/** Gravações escolhidas para a demo (versionáveis; veja a nota de licença no README). */
const RECORDINGS_DIR = join(process.cwd(), 'replays', 'recordings');

const display = (name: string) => CLUB_OVERRIDES[normalizeName(name)]?.shortName ?? name;

/** Apaga as partidas de replay e tudo o que pertence a elas. */
export async function deleteReplayMatches(db: Db) {
  const rows = await db
    .select({ id: t.matches.id })
    .from(t.matches)
    .where(like(t.matches.externalId, `${REPLAY_PREFIX}%`));
  const ids = rows.map((r) => r.id);
  if (!ids.length) return 0;
  const lineups = await db
    .select({ id: t.lineups.id })
    .from(t.lineups)
    .where(inArray(t.lineups.matchId, ids));
  if (lineups.length) {
    await db.delete(t.lineupPlayers).where(
      inArray(
        t.lineupPlayers.lineupId,
        lineups.map((l) => l.id),
      ),
    );
  }
  await db.delete(t.lineups).where(inArray(t.lineups.matchId, ids));
  await db.delete(t.matchEvents).where(inArray(t.matchEvents.matchId, ids));
  await db.delete(t.matchStatistics).where(inArray(t.matchStatistics.matchId, ids));
  await db.delete(t.syncState).where(inArray(t.syncState.matchId, ids));
  await db.delete(t.matches).where(inArray(t.matches.id, ids));
  return ids.length;
}

export class ReplayManager {
  private running: {
    externalId: string;
    speed: number;
    varDemo: boolean;
    provider: ReplayProvider;
  } | null = null;

  private autoplayTimer: NodeJS.Timeout | null = null;
  private autoplayIndex = 0;

  constructor(
    private readonly db: Db,
    private readonly live: LiveService,
    private readonly options: { controls: boolean } = { controls: false },
  ) {}

  get controls() {
    return this.options.controls;
  }

  /**
   * Replay contínuo: ao terminar uma partida, espera um pouco e começa a próxima
   * gravação. Na demo pública sempre há um jogo "ao vivo".
   */
  startAutoplay(speed: number, pauseMs = 60_000) {
    const next = async () => {
      const list = this.recordings();
      if (!list.length) return;
      const rec = list[this.autoplayIndex++ % list.length];
      await this.start(rec.id, speed, true).catch((e) =>
        console.error('[replay] falha no autoplay:', e instanceof Error ? e.message : e),
      );
    };
    this.live.onIdle = () => {
      if (this.autoplayTimer) clearTimeout(this.autoplayTimer);
      this.autoplayTimer = setTimeout(() => void next(), pauseMs);
    };
    void next();
  }

  /** Gravação embutida + partidas encerradas que a importação salvou com detalhes. */
  private loadRecordings(): Map<string, Raw> {
    const map = new Map<string, Raw>();
    const add = (raw: Raw) => {
      if (raw?.fixture?.status?.short === 'FT' && raw.events?.length)
        map.set(String(raw.fixture.id), raw);
    };
    add(JSON.parse(readFileSync(BUILT_IN, 'utf8')).response[0]);
    const sources: [string, (name: string) => boolean][] = [
      [CACHE_DIR, (n) => /^fixtures_ids?-/.test(n)],
      [RECORDINGS_DIR, (n) => n.endsWith('.json')],
    ];
    for (const [dir, accept] of sources) {
      if (!existsSync(dir)) continue;
      for (const f of readdirSync(dir).filter(accept)) {
        try {
          for (const raw of JSON.parse(readFileSync(join(dir, f), 'utf8')).response ?? []) add(raw);
        } catch {
          /* arquivo inválido: ignora */
        }
      }
    }
    return map;
  }

  recordings(): ReplayRecordingDTO[] {
    return [...this.loadRecordings().values()]
      .map((raw) => ({
        id: String(raw.fixture.id),
        label: `${display(raw.teams.home.name)} ${raw.goals.home} x ${raw.goals.away} ${display(raw.teams.away.name)}`,
        date: raw.fixture.date,
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  async status(): Promise<ReplayStatusDTO> {
    let running: ReplayStatusDTO['running'] = null;
    if (this.running) {
      const [m] = await this.db
        .select({ id: t.matches.id })
        .from(t.matches)
        .where(eq(t.matches.externalId, this.running.externalId));
      if (m) {
        running = {
          matchId: m.id,
          speed: this.running.speed,
          varDemo: this.running.varDemo,
          finished: this.running.provider.finished,
        };
      }
    }
    return {
      available: true,
      controls: this.options.controls,
      running,
      recordings: this.recordings(),
    };
  }

  async start(recordingId: string, speed: number, varDemo: boolean) {
    const recording = this.loadRecordings().get(recordingId);
    if (!recording) return null;
    await this.stop();
    const provider = new ReplayProvider({ recording, speed, varDemo });
    this.running = { externalId: provider.externalId, speed, varDemo, provider };
    this.live.setProvider(provider);
    const [matchId] = await this.live.tick(); // primeira rodada já cria a partida
    return matchId ?? null;
  }

  async stop() {
    this.live.setProvider(null);
    this.running = null;
    await deleteReplayMatches(this.db);
  }
}
