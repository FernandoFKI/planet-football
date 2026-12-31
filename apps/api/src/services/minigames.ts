import type { Db } from '../db/client';
import * as repo from '../repositories/minigames.repository';

/** Minijogos: só leitura da base, sem chamadas à API de futebol. */
export const guessMatches = (db: Db, count: number) => repo.randomFinishedMatches(db, count);
export const stadiumQuiz = (db: Db, count: number) => repo.stadiumQuiz(db, count);
export const draft = (db: Db) => repo.draft(db, 5, 3);
