/**
 * Regras dos minijogos (funções puras, com teste). Os dados vêm da base: partidas,
 * estádios e jogadores reais; só a campanha do "Time do sorteio" é simulada.
 */
import type { PlayerPosition, SquadPlayerDTO } from '@pf/shared';

// ---------- Placar exato ----------

/** Bolão: placar exato vale 3; acertar só o vencedor (ou o empate) vale 1. */
export function scoreGuess(guess: [number, number], real: [number, number]): 0 | 1 | 3 {
  if (guess[0] === real[0] && guess[1] === real[1]) return 3;
  return Math.sign(guess[0] - guess[1]) === Math.sign(real[0] - real[1]) ? 1 : 0;
}

// ---------- sorteio (gerador com semente) ----------

/** Números pseudoaleatórios repetíveis (mulberry32): a mesma semente, a mesma campanha. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Embaralha (Fisher-Yates) sem mexer na lista original. */
export function shuffle<T>(list: T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------- Time do sorteio ----------

/** As cinco vagas do time, uma por rodada do sorteio (a última aceita qualquer posição). */
export const SLOTS: { position: PlayerPosition | null; label: string }[] = [
  { position: 'GK', label: 'Goleiro' },
  { position: 'DF', label: 'Defesa' },
  { position: 'MF', label: 'Meio-campo' },
  { position: 'FW', label: 'Ataque' },
  { position: null, label: 'Coringa' },
];

/**
 * Força de 40 a 95 pelos números do jogador nas partidas importadas: jogos
 * (até 15 contam), gols e assistências. Goleiro titular ganha pelos jogos como titular.
 */
export function playerRating(p: SquadPlayerDTO): number {
  const games = Math.min(p.appearances, 15);
  const keeper = p.position === 'GK' ? Math.min(p.starts, 15) : 0;
  const raw = 45 + 2.2 * games + 4 * p.goals + 3 * p.assists + keeper;
  return Math.max(40, Math.min(95, Math.round(raw)));
}

/** Opções da rodada: até 4 jogadores da posição (sem ninguém nela, qualquer posição). */
export function draftOptions(
  players: SquadPlayerDTO[],
  position: PlayerPosition | null,
  rand: () => number,
  taken: Set<number> = new Set(),
): SquadPlayerDTO[] {
  const free = players.filter((p) => !taken.has(p.player.id));
  const same = position ? free.filter((p) => p.position === position) : free;
  const pool = same.length ? same : free;
  return shuffle(pool, rand).slice(0, 4);
}

/** Força do adversário pelos pontos por jogo (0 a 3) nas partidas da base. */
export const opponentRating = (pointsPerGame: number | null) =>
  Math.round(45 + 14 * (pointsPerGame ?? 1.3));

export const teamRating = (ratings: number[]) =>
  ratings.length ? Math.round(ratings.reduce((a, b) => a + b, 0) / ratings.length) : 0;

/** Sorteio de Poisson (gols de um time numa partida). */
function poisson(lambda: number, rand: () => number) {
  const limit = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rand();
  } while (p > limit && k < 12);
  return k - 1;
}

export interface SimulatedGame {
  you: number;
  them: number;
  /** Pênaltis [você, eles], quando empata. */
  penalties: [number, number] | null;
  won: boolean;
}

/** Uma partida de mata-mata: mais força, mais gols esperados; empate vai aos pênaltis. */
export function simulateGame(you: number, them: number, rand: () => number): SimulatedGame {
  const ratio = you / them;
  const a = poisson(1.35 * ratio ** 2, rand);
  const b = poisson(1.35 / ratio ** 2, rand);
  if (a !== b) return { you: a, them: b, penalties: null, won: a > b };
  let pa = 0;
  let pb = 0;
  for (let i = 0; i < 5; i++) {
    if (rand() < 0.75) pa++;
    if (rand() < 0.75) pb++;
  }
  while (pa === pb) {
    const x = rand() < 0.75;
    const y = rand() < 0.75;
    pa += x ? 1 : 0;
    pb += y ? 1 : 0;
  }
  return { you: a, them: b, penalties: [pa, pb], won: pa > pb };
}

export const STAGES = ['Quartas de final', 'Semifinal', 'Final'] as const;

/** Campanha de três jogos: para na primeira derrota. */
export function runCampaign(you: number, opponents: number[], rand: () => number) {
  const games: (SimulatedGame & { stage: string; opponent: number })[] = [];
  for (const [i, opp] of opponents.slice(0, STAGES.length).entries()) {
    const g = simulateGame(you, opp, rand);
    games.push({ ...g, stage: STAGES[i], opponent: i });
    if (!g.won) break;
  }
  const champion = games.length === STAGES.length && games.at(-1)!.won;
  return { games, champion, reached: games.length };
}
