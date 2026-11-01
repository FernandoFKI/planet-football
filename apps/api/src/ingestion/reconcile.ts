/**
 * Reconciliação de eventos (ARCHITECTURE.md §9). Função pura: recebe o que
 * está no banco e o que veio no snapshot, devolve as operações a fazer.
 */
import type { EventType, PlanetEvent } from '../domain/models';

/** Famílias: uma correção de detalhe (gol normal → pênalti) vira UPDATE, não evento novo. */
const FAMILY: Record<EventType, string> = {
  GOAL: 'GOAL',
  OWN_GOAL: 'GOAL',
  PENALTY_GOAL: 'GOAL',
  MISSED_PENALTY: 'MISS',
  YELLOW: 'CARD',
  SECOND_YELLOW: 'CARD',
  RED: 'CARD',
  SUBSTITUTION: 'SUB',
  VAR: 'VAR',
};

/** Ausências seguidas, em snapshots válidos, para cancelar um evento. */
export const CANCEL_AFTER_MISSES = 2;

export interface KeyedEvent extends PlanetEvent {
  fingerprint: string;
}

/**
 * tipo|time|minuto|acréscimo|ordinal — o jogador fica de fora de propósito,
 * para que a troca de autor seja uma correção do mesmo evento.
 */
export function withFingerprints(events: PlanetEvent[]): KeyedEvent[] {
  const seen = new Map<string, number>();
  return events.map((e) => {
    const base = [FAMILY[e.type], e.teamExternalId ?? '-', e.minute, e.extraMinute ?? 0].join('|');
    const ordinal = (seen.get(base) ?? 0) + 1;
    seen.set(base, ordinal);
    return { ...e, fingerprint: `${base}|${ordinal}` };
  });
}

export interface StoredEvent {
  id: number;
  fingerprint: string;
  status: 'VALID' | 'CORRECTED' | 'CANCELLED';
  missingCount: number;
  /** Campos comparáveis, já no formato do modelo (ids externos). */
  type: EventType;
  detail: string | null;
  playerExternalId: string | null;
  assistExternalId: string | null;
}

export type EventOp =
  | { kind: 'insert'; event: KeyedEvent }
  | { kind: 'update'; id: number; event: KeyedEvent; status: 'VALID' | 'CORRECTED' }
  | { kind: 'seen'; id: number }
  | { kind: 'missing'; id: number; missingCount: number }
  | { kind: 'cancel'; id: number };

export interface ReconcileResult {
  ops: EventOp[];
  /** Snapshot descartado por parecer incompleto. */
  suspicious: boolean;
}

function changed(stored: StoredEvent, e: KeyedEvent) {
  return (
    stored.type !== e.type ||
    stored.detail !== e.detail ||
    stored.playerExternalId !== (e.player?.externalId ?? null) ||
    stored.assistExternalId !== (e.assist?.externalId ?? null)
  );
}

export function reconcileEvents(stored: StoredEvent[], incoming: PlanetEvent[]): ReconcileResult {
  const active = stored.filter((s) => s.status !== 'CANCELLED');

  // Lista caindo para zero quando havia eventos = resposta incompleta. Não mexe em nada.
  if (incoming.length === 0 && active.length > 0) return { ops: [], suspicious: true };

  const keyed = withFingerprints(incoming);
  const byFingerprint = new Map(stored.map((s) => [s.fingerprint, s]));
  const ops: EventOp[] = [];
  const present = new Set<string>();

  for (const e of keyed) {
    present.add(e.fingerprint);
    const s = byFingerprint.get(e.fingerprint);
    if (!s) {
      ops.push({ kind: 'insert', event: e });
    } else if (s.status === 'CANCELLED') {
      // reapareceu depois de cancelado (ex.: VAR voltou atrás)
      ops.push({ kind: 'update', id: s.id, event: e, status: 'CORRECTED' });
    } else if (changed(s, e)) {
      ops.push({ kind: 'update', id: s.id, event: e, status: 'CORRECTED' });
    } else {
      ops.push({ kind: 'seen', id: s.id });
    }
  }

  for (const s of active) {
    if (present.has(s.fingerprint)) continue;
    const missingCount = s.missingCount + 1;
    ops.push(
      missingCount >= CANCEL_AFTER_MISSES
        ? { kind: 'cancel', id: s.id }
        : { kind: 'missing', id: s.id, missingCount },
    );
  }

  return { ops, suspicious: false };
}
