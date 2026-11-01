import type { PlayerPosition, SquadPlayerDTO } from '@pf/shared';
import { usualPosition } from './playerStats';

export interface SquadLineupRow {
  playerId: number;
  name: string;
  matchId: number;
  starter: boolean;
  position: string | null;
  shirtNumber: number | null;
}

export interface SquadEventRow {
  matchId: number;
  type: string;
  playerId: number | null;
  assistPlayerId: number | null;
}

const SCORED = new Set(['GOAL', 'PENALTY_GOAL']);
const ORDER: Record<PlayerPosition, number> = { GK: 0, DF: 1, MF: 2, FW: 3 };

/** Valor que mais aparece (empate: o primeiro). */
function mode<T>(values: T[]): T | null {
  const count = new Map<T, number>();
  let best: T | null = null;
  let max = 0;
  for (const v of values) {
    const n = (count.get(v) ?? 0) + 1;
    count.set(v, n);
    if (n > max) {
      best = v;
      max = n;
    }
  }
  return best;
}

/**
 * Elenco a partir das escalações e dos lances do próprio clube (eventos já
 * filtrados pelo time e sem os anulados). Quem só ficou no banco aparece com 0 jogos.
 * Ordem: goleiros, defensores, meio-campistas, atacantes; dentro de cada grupo, mais jogos.
 */
export function buildSquad(lineups: SquadLineupRow[], events: SquadEventRow[]): SquadPlayerDTO[] {
  const players = new Map<
    number,
    {
      name: string;
      rows: SquadLineupRow[];
      played: Set<number>;
      starts: Set<number>;
      goals: number;
      assists: number;
    }
  >();
  const get = (id: number, name: string) => {
    let p = players.get(id);
    if (!p) {
      p = { name, rows: [], played: new Set(), starts: new Set(), goals: 0, assists: 0 };
      players.set(id, p);
    }
    return p;
  };

  for (const r of lineups) {
    const p = get(r.playerId, r.name);
    p.rows.push(r);
    if (r.starter) {
      p.played.add(r.matchId);
      p.starts.add(r.matchId);
    }
  }
  for (const e of events) {
    if (e.type === 'SUBSTITUTION' && e.assistPlayerId)
      players.get(e.assistPlayerId)?.played.add(e.matchId);
    if (!SCORED.has(e.type)) continue;
    if (e.playerId) {
      const p = players.get(e.playerId);
      if (p) {
        p.goals++;
        p.played.add(e.matchId);
      }
    }
    if (e.assistPlayerId) {
      const p = players.get(e.assistPlayerId);
      if (p) {
        p.assists++;
        p.played.add(e.matchId);
      }
    }
  }

  return [...players.entries()]
    .map(([id, p]) => ({
      player: { id, name: p.name },
      position: usualPosition(
        p.rows.map((r) => ({
          matchId: r.matchId,
          teamId: 0,
          starter: r.starter,
          position: r.position,
        })),
      ),
      number: mode(p.rows.map((r) => r.shirtNumber).filter((n): n is number => n !== null)),
      appearances: p.played.size,
      starts: p.starts.size,
      goals: p.goals,
      assists: p.assists,
    }))
    .sort(
      (a, b) =>
        (a.position ? ORDER[a.position] : 9) - (b.position ? ORDER[b.position] : 9) ||
        b.appearances - a.appearances ||
        a.player.name.localeCompare(b.player.name, 'pt-BR'),
    );
}
