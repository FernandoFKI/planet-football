import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDb } from '../db/client';
import { AppError, parse } from '../http/errors';
import {
  CONTENT_TYPE,
  getMedia,
  getMediaVariant,
  MEDIA_KINDS,
  MEDIA_SIZES,
  sniffImage,
  type MediaSize,
} from '../services/media.service';
import * as svc from '../services/football.service';

const idParam = z.object({ id: z.coerce.number().int().positive() });
const codeParam = z.object({ code: z.string().regex(/^[A-Za-z0-9-]{2,10}$/, 'código inválido') });
const regionParam = z.object({
  id: z.string().regex(/^[A-Za-z]{2}-[A-Za-z0-9]{1,3}$/, 'use o formato ISO 3166-2, ex.: BR-SP'),
});
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use o formato AAAA-MM-DD');
const dateRange = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const health = async (_req: Request, res: Response) => {
  res.json(svc.getHealth());
};

export const countries = async (_req: Request, res: Response) => {
  res.json(await svc.listCountries(getDb()));
};

export const countryRegions = async (req: Request, res: Response) => {
  const { code } = parse(codeParam, req.params);
  res.json(await svc.listRegions(getDb(), code));
};

export const countryStadiums = async (req: Request, res: Response) => {
  const { code } = parse(codeParam, req.params);
  res.json(await svc.listCountryStadiums(getDb(), code));
};

export const regionStadiums = async (req: Request, res: Response) => {
  const { id } = parse(regionParam, req.params);
  res.json(await svc.listRegionStadiums(getDb(), id));
};

export const stadium = async (req: Request, res: Response) => {
  const { id } = parse(idParam, req.params);
  res.json(await svc.getStadium(getDb(), id));
};

export const stadiumMatches = async (req: Request, res: Response) => {
  const { id } = parse(idParam, req.params);
  const { from, to } = parse(dateRange, req.query);
  res.json(await svc.listStadiumMatches(getDb(), id, from, to));
};

export const club = async (req: Request, res: Response) => {
  const { id } = parse(idParam, req.params);
  res.json(await svc.getClub(getDb(), id));
};

const seasonQuery = z.object({ season: z.string().max(20).optional() });

export const competitions = async (_req: Request, res: Response) => {
  res.json(await svc.listCompetitions(getDb()));
};

export const competition = async (req: Request, res: Response) => {
  const { id } = parse(idParam, req.params);
  res.json(await svc.getCompetition(getDb(), id));
};

export const competitionStandings = async (req: Request, res: Response) => {
  const { id } = parse(idParam, req.params);
  const { season } = parse(seasonQuery, req.query);
  res.json(await svc.getStandings(getDb(), id, season));
};

export const competitionRounds = async (req: Request, res: Response) => {
  const { id } = parse(idParam, req.params);
  const { season } = parse(seasonQuery, req.query);
  res.json(await svc.getRounds(getDb(), id, season));
};

export const competitionMatches = async (req: Request, res: Response) => {
  const { id } = parse(idParam, req.params);
  const { season, round } = parse(
    seasonQuery.extend({ round: z.string().max(60).optional() }),
    req.query,
  );
  res.json(await svc.listCompetitionMatches(getDb(), id, season, round));
};

export const liveMatches = async (_req: Request, res: Response) => {
  res.json(await svc.listLiveMatches(getDb()));
};

/** Fuso de quem consulta, em minutos a leste de UTC (Brasília = -180). */
const offset = z.coerce.number().int().min(-840).max(840).default(0);

export const matchesOnDate = async (req: Request, res: Response) => {
  const q = parse(z.object({ date: isoDate, offset }), req.query);
  res.json(await svc.listMatchesOnDate(getDb(), q.date, q.offset));
};

export const matchDays = async (req: Request, res: Response) => {
  const q = parse(z.object({ from: isoDate, to: isoDate, offset }), req.query);
  res.json(await svc.listMatchDays(getDb(), q.from, q.to, q.offset));
};

export const nearestMatchDay = async (req: Request, res: Response) => {
  const q = parse(z.object({ date: isoDate, offset }), req.query);
  res.json(await svc.nearestMatchDay(getDb(), q.date, q.offset));
};

export const match = async (req: Request, res: Response) => {
  const { id } = parse(idParam, req.params);
  res.json(await svc.getMatch(getDb(), id));
};

export const search = async (req: Request, res: Response) => {
  const { q } = parse(
    z.object({ q: z.string().trim().min(2, 'digite ao menos 2 letras').max(60) }),
    req.query,
  );
  res.json(await svc.search(getDb(), q));
};

export const matchEvents = async (req: Request, res: Response) => {
  const { id } = parse(idParam, req.params);
  res.json(await svc.listMatchEvents(getDb(), id));
};

export const matchStatistics = async (req: Request, res: Response) => {
  const { id } = parse(idParam, req.params);
  res.json(await svc.listMatchStatistics(getDb(), id));
};

export const matchLineups = async (req: Request, res: Response) => {
  const { id } = parse(idParam, req.params);
  res.json(await svc.listMatchLineups(getDb(), id));
};

export const media = async (req: Request, res: Response) => {
  const { kind, file } = parse(
    z.object({
      kind: z.enum(MEDIA_KINDS),
      file: z.string().regex(/^\d{1,9}\.png$/, 'arquivo inválido'),
    }),
    req.params,
  );
  // ?s=32|64|128: versão pequena em WebP; sem ?s, o original.
  const { s: size } = parse(
    z.object({
      s: z.coerce
        .number()
        .refine((n): n is MediaSize => (MEDIA_SIZES as readonly number[]).includes(n), {
          message: `tamanho inválido (use ${MEDIA_SIZES.join(', ')})`,
        })
        .optional(),
    }),
    { s: req.query.s },
  );
  const id = file.replace('.png', '');
  const image = size
    ? ((await getMediaVariant(kind, id, size)) ?? (await getMedia(kind, id)))
    : await getMedia(kind, id);
  if (!image) {
    // sem cache longo na falha: quando a CDN voltar, o escudo aparece
    res.set('Cache-Control', 'no-store');
    throw new AppError(404, 'NOT_FOUND', 'Imagem indisponível.');
  }
  // Mesmo cache longo para o original e para os WebP; o ETag do Express (res.send)
  // responde 304 a quem revalidar.
  res
    .set('Cache-Control', 'public, max-age=604800, immutable')
    .set('X-Content-Type-Options', 'nosniff')
    .type(CONTENT_TYPE[sniffImage(image) ?? 'png'])
    .send(image);
};

export const matchHeadToHead = async (req: Request, res: Response) => {
  const { id } = parse(idParam, req.params);
  res.json(await svc.getHeadToHead(getDb(), id));
};

export const player = async (req: Request, res: Response) => {
  const { id } = parse(idParam, req.params);
  res.json(await svc.getPlayer(getDb(), id));
};

export const competitionLeaders = async (req: Request, res: Response) => {
  const { id } = parse(idParam, req.params);
  const { season } = parse(seasonQuery, req.query);
  res.json(await svc.getCompetitionLeaders(getDb(), id, season));
};

export const clubSquad = async (req: Request, res: Response) => {
  const { id } = parse(idParam, req.params);
  res.json(await svc.getClubSquad(getDb(), id));
};
