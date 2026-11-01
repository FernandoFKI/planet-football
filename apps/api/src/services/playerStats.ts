import type { PlayerPosition, PlayerTotalsDTO } from '@pf/shared';

/** Linha de escalação do jogador numa partida. */
export interface AppearanceRow {
  matchId: number;
  teamId: number;
  starter: boolean;
  /** Posição na escalação (GK/DF/MF/FW ou G/D/M/F). */
  position?: string | null;
  shirtNumber?: number | null;
}

// a API manda G/D/M/F; o normalizador já grava GK/DF/MF/FW. Aceita os dois.
const POSITION = {
  G: 'GK',
  D: 'DF',
  M: 'MF',
  F: 'FW',
  GK: 'GK',
  DF: 'DF',
  MF: 'MF',
  FW: 'FW',
} as const;

/** Posição mais frequente nas escalações (desempate: a que apareceu primeiro). */
export function usualPosition(rows: AppearanceRow[]): PlayerPosition | null {
  const count = new Map<PlayerPosition, number>();
  for (const r of rows) {
    const p = POSITION[r.position as keyof typeof POSITION];
    if (p) count.set(p, (count.get(p) ?? 0) + 1);
  }
  let best: PlayerPosition | null = null;
  let max = 0;
  for (const [p, n] of count) {
    if (n > max) {
      best = p;
      max = n;
    }
  }
  return best;
}

/** Lance válido em que o jogador aparece como autor ou como assistente/quem entra. */
export interface PlayerEventRow {
  matchId: number;
  type: string;
  teamId: number | null;
  /** O jogador é o autor do lance (gol, cartão, quem sai na substituição). */
  asPlayer: boolean;
  /** O jogador é o assistente (gols) ou quem entra (substituição). */
  asAssist: boolean;
}

export interface PlayerMatchLine {
  matchId: number;
  clubId: number | null;
  started: boolean;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
}

const SCORED = new Set(['GOAL', 'PENALTY_GOAL']);
const GOAL_TYPES = new Set(['GOAL', 'PENALTY_GOAL', 'OWN_GOAL']);

/**
 * Junta escalações e lances em números por partida e no total.
 * - Entrou em campo = titular, ou entrou numa substituição (aparece como "quem entra").
 * - Gol contra não conta como gol do jogador (fica em `ownGoals`).
 * - Segundo amarelo conta como amarelo e como vermelho, como nas súmulas.
 * - Sem escalação importada, a partida ainda conta se ele marcou, deu assistência ou levou cartão.
 */
export function aggregatePlayer(appearances: AppearanceRow[], events: PlayerEventRow[]) {
  const lines = new Map<number, PlayerMatchLine & { played: boolean }>();
  const line = (matchId: number) => {
    let l = lines.get(matchId);
    if (!l) {
      l = {
        matchId,
        clubId: null,
        started: false,
        played: false,
        goals: 0,
        assists: 0,
        yellowCards: 0,
        redCards: 0,
      };
      lines.set(matchId, l);
    }
    return l;
  };

  for (const a of appearances) {
    const l = line(a.matchId);
    l.clubId = a.teamId;
    l.started = a.starter;
    if (a.starter) l.played = true;
  }

  const totals: PlayerTotalsDTO = {
    appearances: 0,
    starts: 0,
    goals: 0,
    penaltyGoals: 0,
    ownGoals: 0,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
  };

  for (const e of events) {
    const l = line(e.matchId);
    if (e.type === 'SUBSTITUTION') {
      if (e.asAssist) l.played = true; // entrou
      if (l.clubId === null && e.teamId) l.clubId = e.teamId;
      continue;
    }
    if (!e.asPlayer && !(e.asAssist && GOAL_TYPES.has(e.type))) continue;
    l.played = true;
    if (e.asPlayer && SCORED.has(e.type)) {
      l.goals++;
      totals.goals++;
      if (e.type === 'PENALTY_GOAL') totals.penaltyGoals++;
      if (l.clubId === null && e.teamId) l.clubId = e.teamId;
    } else if (e.asPlayer && e.type === 'OWN_GOAL') {
      totals.ownGoals++;
    } else if (e.asAssist && SCORED.has(e.type)) {
      l.assists++;
      totals.assists++;
      if (l.clubId === null && e.teamId) l.clubId = e.teamId;
    } else if (e.asPlayer && e.type === 'YELLOW') {
      l.yellowCards++;
      totals.yellowCards++;
    } else if (e.asPlayer && e.type === 'SECOND_YELLOW') {
      l.yellowCards++;
      l.redCards++;
      totals.yellowCards++;
      totals.redCards++;
    } else if (e.asPlayer && e.type === 'RED') {
      l.redCards++;
      totals.redCards++;
    }
  }

  const played = [...lines.values()].filter((l) => l.played);
  totals.appearances = played.length;
  totals.starts = played.filter((l) => l.started).length;
  return {
    totals,
    lines: played.map((l): PlayerMatchLine => ({
      matchId: l.matchId,
      clubId: l.clubId,
      started: l.started,
      goals: l.goals,
      assists: l.assists,
      yellowCards: l.yellowCards,
      redCards: l.redCards,
    })),
  };
}
