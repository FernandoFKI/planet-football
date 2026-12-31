import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError, type ZodTypeAny, type z } from 'zod';

/** Erro com status HTTP e código estável para o frontend (formato §14). */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** "Clube não encontrado.", "Partida não encontrada." (concordância com o substantivo). */
export const notFound = (what: string, feminine = false) =>
  new AppError(404, 'NOT_FOUND', `${what} não encontrad${feminine ? 'a' : 'o'}.`);

export const badRequest = (message: string) => new AppError(400, 'BAD_REQUEST', message);

/** Valida params/query; erros viram 400 com a primeira mensagem do Zod. */
export function parse<S extends ZodTypeAny>(schema: S, value: unknown): z.infer<S> {
  try {
    return schema.parse(value);
  } catch (e) {
    if (e instanceof ZodError) {
      const issue = e.issues[0];
      const field = issue.path.join('.') || 'parâmetro';
      throw new AppError(400, 'BAD_REQUEST', `${field}: ${issue.message}`);
    }
    throw e;
  }
}

/** Express 4 não captura promessas rejeitadas; isto repassa o erro ao handler central. */
export const handle =
  (fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
