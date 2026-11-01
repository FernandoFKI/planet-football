import { describe, expect, it } from 'vitest';
import type { PlanetEvent } from '../src/domain/models';
import { reconcileEvents, withFingerprints, type StoredEvent } from '../src/ingestion/reconcile';

const goal = (minute: number, player: string, extra: number | null = null): PlanetEvent => ({
  externalId: null,
  type: 'GOAL',
  detail: 'Normal Goal',
  teamExternalId: '126',
  player: { externalId: player, name: player },
  assist: null,
  minute,
  extraMinute: extra,
});

/** Simula o banco depois de aplicar as operações. */
function store(events: PlanetEvent[]): StoredEvent[] {
  return withFingerprints(events).map((e, i) => ({
    id: i + 1,
    fingerprint: e.fingerprint,
    status: 'VALID',
    missingCount: 0,
    type: e.type,
    detail: e.detail,
    playerExternalId: e.player?.externalId ?? null,
    assistExternalId: e.assist?.externalId ?? null,
  }));
}

describe('fingerprint', () => {
  it('distingue dois gols do mesmo time no mesmo minuto pelo ordinal', () => {
    const [a, b] = withFingerprints([goal(10, 'x'), goal(10, 'y')]);
    expect(a.fingerprint).toBe('GOAL|126|10|0|1');
    expect(b.fingerprint).toBe('GOAL|126|10|0|2');
  });

  it('não depende do jogador e separa acréscimo', () => {
    expect(withFingerprints([goal(45, 'x', 3)])[0].fingerprint).toBe('GOAL|126|45|3|1');
  });
});

describe('reconcileEvents', () => {
  it('primeiro snapshot insere tudo', () => {
    const r = reconcileEvents([], [goal(10, 'a'), goal(30, 'b')]);
    expect(r.ops.map((o) => o.kind)).toEqual(['insert', 'insert']);
  });

  it('evento igual é só marcado como visto', () => {
    const r = reconcileEvents(store([goal(10, 'a')]), [goal(10, 'a')]);
    expect(r.ops).toEqual([{ kind: 'seen', id: 1 }]);
  });

  it('troca de autor vira correção do mesmo evento', () => {
    const r = reconcileEvents(store([goal(10, 'a')]), [goal(10, 'b')]);
    expect(r.ops).toMatchObject([{ kind: 'update', id: 1, status: 'CORRECTED' }]);
  });

  it('gol que some só é cancelado após 2 ausências seguidas', () => {
    const db = store([goal(10, 'a'), goal(67, 'b')]);
    const first = reconcileEvents(db, [goal(10, 'a')]);
    expect(first.ops).toContainEqual({ kind: 'missing', id: 2, missingCount: 1 });

    db[1].missingCount = 1;
    const second = reconcileEvents(db, [goal(10, 'a')]);
    expect(second.ops).toContainEqual({ kind: 'cancel', id: 2 });
  });

  it('evento que some uma vez e volta não é cancelado', () => {
    const db = store([goal(67, 'b')]);
    db[0].missingCount = 1;
    expect(reconcileEvents(db, [goal(67, 'b')]).ops).toEqual([{ kind: 'seen', id: 1 }]);
  });

  it('resposta vazia com eventos no banco é suspeita e não muda nada', () => {
    const r = reconcileEvents(store([goal(10, 'a')]), []);
    expect(r).toEqual({ ops: [], suspicious: true });
  });

  it('evento cancelado que reaparece volta como corrigido', () => {
    const db = store([goal(67, 'b')]);
    db[0].status = 'CANCELLED';
    expect(reconcileEvents(db, [goal(67, 'b')]).ops).toMatchObject([
      { kind: 'update', id: 1, status: 'CORRECTED' },
    ]);
  });
});
