import { join } from 'node:path';
import type { PlanetMatch, PlanetTeam } from '../../../domain/models';
import type { FootballProvider, SnapshotResult } from '../types';
import { ApiFootballError, BudgetExceededError, type ApiFootballClient } from './client';
import { normalizeFixture, normalizeSnapshot, normalizeTeamEntry } from './normalizer';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any;

/** Máximo de partidas por chamada no parâmetro `ids`. */
export const SNAPSHOT_BATCH = 20;

/** Mensagem da API quando o plano não permite o parâmetro `ids` (plano gratuito). */
const IDS_NOT_ALLOWED = /ids parameter/i;

export class ApiFootballProvider implements FootballProvider {
  readonly name = 'api-football';
  /** Vira false na primeira recusa do `ids`; daí em diante, uma partida por chamada. */
  batchAllowed: boolean;

  constructor(
    private readonly client: ApiFootballClient,
    private readonly warn: (msg: string) => void = () => {},
    /** false: já se sabe que o plano não aceita lote (não gasta uma chamada para descobrir). */
    opts: { batch?: boolean } = {},
  ) {
    this.batchAllowed = opts.batch ?? true;
  }

  async getSeasonFixtures(leagueId: string, season: string): Promise<PlanetMatch[]> {
    // A Fase 0 já salvou este arquivo para a Série A; reaproveita quando existir.
    const legacy = join(process.cwd(), 'replays', 'raw', `03-fixtures-serie-a-${season}.json`);
    const rows = await this.client.get(
      '/fixtures',
      { league: leagueId, season },
      leagueId === '71' ? legacy : undefined,
    );
    return rows.map(normalizeFixture);
  }

  async getSeasonTeams(leagueId: string, season: string): Promise<PlanetTeam[]> {
    const rows = await this.client.get('/teams', { league: leagueId, season });
    return rows.map(normalizeTeamEntry);
  }

  async getFixturesByDate(dateUtc: string, leagueIds: string[]): Promise<PlanetMatch[]> {
    const rows = await this.client.get('/fixtures', { date: dateUtc });
    return rows.filter((r) => leagueIds.includes(String(r.league.id))).map(normalizeFixture);
  }

  async getLiveFixtures(leagueIds: string[]): Promise<PlanetMatch[]> {
    const rows = await this.client.get('/fixtures', { live: leagueIds.join('-') });
    return rows.map(normalizeFixture);
  }

  async getFixtureSnapshots(externalIds: string[]): Promise<SnapshotResult[]> {
    const results: SnapshotResult[] = [];
    const toResults = (batch: string[], rows: Raw[]) => {
      const byId = new Map(rows.map((r) => [String(r.fixture.id), r]));
      for (const id of batch) {
        const raw = byId.get(id);
        results.push(
          raw
            ? { ok: true, snapshot: normalizeSnapshot(raw, new Date(), this.warn) }
            : { ok: false, externalId: id, reason: 'ausente na resposta' },
        );
      }
    };

    let i = 0;
    while (i < externalIds.length) {
      if (this.batchAllowed && externalIds.length - i > 1) {
        const batch = externalIds.slice(i, i + SNAPSHOT_BATCH);
        try {
          toResults(batch, await this.client.get('/fixtures', { ids: batch.join('-') }));
          i += batch.length;
          continue;
        } catch (e) {
          if (e instanceof BudgetExceededError) throw e;
          if (!(e instanceof ApiFootballError) || !IDS_NOT_ALLOWED.test(e.message)) throw e;
          this.batchAllowed = false;
          this.warn('plano não permite buscar partidas em lote; usando 1 chamada por partida');
        }
      }
      const id = externalIds[i];
      try {
        toResults([id], await this.client.get('/fixtures', { id }));
      } catch (e) {
        // sem cota: devolve o que já veio (quem chama grava e avisa para continuar amanhã)
        if (e instanceof BudgetExceededError) {
          results.push({ ok: false, externalId: id, reason: e.message, budget: true });
          return results;
        }
        results.push({ ok: false, externalId: id, reason: (e as Error).message });
      }
      i++;
    }
    return results;
  }
}
