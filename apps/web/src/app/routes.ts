/**
 * Rotas do frontend (ARCHITECTURE.md §13). A URL é a fonte da verdade:
 * ela decide para onde a câmera vai e qual painel aparece.
 */
export type AppRoute =
  | { page: 'explore'; level: 'planet' }
  | { page: 'explore'; level: 'country'; countryCode: string }
  | { page: 'explore'; level: 'region'; countryCode: string; regionId: string }
  | { page: 'stadium'; id: number }
  /** Estádio em tela cheia (o globo continua montado por baixo, parado). */
  | { page: 'stadium3d'; id: number }
  | { page: 'match'; id: number }
  | { page: 'club'; id: number }
  | { page: 'competition'; id: number }
  | { page: 'player'; id: number }
  | { page: 'competitions' }
  | { page: 'live' }
  | { page: 'agenda' }
  | { page: 'search' }
  /** Minijogos de navegador (/minijogos e /minijogos/:jogo). */
  | { page: 'minigames'; game: string | null }
  | { page: 'unknown' };

export function parseAppPath(pathname: string): AppRoute {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return { page: 'explore', level: 'planet' };
  if (path === '/live') return { page: 'live' };
  if (path === '/agenda') return { page: 'agenda' };
  if (path === '/search') return { page: 'search' };
  if (path === '/competitions') return { page: 'competitions' };
  // "/jogos" é um apelido curto: o App troca a URL por /minijogos
  if (path === '/minijogos' || path === '/jogos') return { page: 'minigames', game: null };
  const game = /^\/minijogos\/([a-z0-9-]{2,30})$/.exec(path);
  if (game) return { page: 'minigames', game: game[1] };

  const country = /^\/country\/([a-z]{2})$/i.exec(path);
  if (country) return { page: 'explore', level: 'country', countryCode: country[1].toUpperCase() };

  const region = /^\/region\/([a-z]{2})-([a-z0-9]{1,3})$/i.exec(path);
  if (region) {
    const countryCode = region[1].toUpperCase();
    return {
      page: 'explore',
      level: 'region',
      countryCode,
      regionId: `${countryCode}-${region[2].toUpperCase()}`,
    };
  }

  const stadium3d = /^\/stadium\/(\d+)\/3d$/.exec(path);
  if (stadium3d) return { page: 'stadium3d', id: Number(stadium3d[1]) };

  const entity = /^\/(stadium|match|club|competition|player)\/(\d+)$/.exec(path);
  if (entity) {
    return {
      page: entity[1] as 'stadium' | 'match' | 'club' | 'competition' | 'player',
      id: Number(entity[2]),
    };
  }

  return { page: 'unknown' };
}

export const countryPath = (iso2: string) => `/country/${iso2}`;
export const regionPath = (regionId: string) => `/region/${regionId}`;
export const stadiumPath = (id: number) => `/stadium/${id}`;
export const stadium3dPath = (id: number) => `/stadium/${id}/3d`;
export const matchPath = (id: number) => `/match/${id}`;
export const clubPath = (id: number) => `/club/${id}`;
export const playerPath = (id: number) => `/player/${id}`;
export const competitionPath = (id: number) => `/competition/${id}`;
/** Agenda num dia, opcionalmente filtrada por competição (`?camp=<id>`). */
export const agendaPath = (date?: string, competition?: number | null) => {
  const p = new URLSearchParams();
  if (date) p.set('d', date);
  if (competition) p.set('camp', String(competition));
  const q = p.toString();
  return q ? `/agenda?${q}` : '/agenda';
};
export const searchPath = (q: string) => `/search?q=${encodeURIComponent(q)}`;
export const minigamesPath = (game?: string) => (game ? `/minijogos/${game}` : '/minijogos');

/** "BR-RJ" → "BR". */
export const countryOfRegion = (regionId: string) => regionId.split('-')[0];

// ---------- navegação v2 (docs/ARCHITECTURE.md, "Navegação v2") ----------

export type NavSection = 'inicio' | 'jogos' | 'tabelas' | 'explorar' | 'minijogos';

/** Qual item do menu fica aceso nesta URL (null = nenhum, ex.: busca, clube). */
export function navSection(pathname: string): NavSection | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return 'inicio';
  if (/^\/(agenda|live)$/.test(path) || path.startsWith('/match/')) return 'jogos';
  if (path === '/competitions' || path.startsWith('/competition/')) return 'tabelas';
  if (/^\/(country|region|stadium)\//.test(path)) return 'explorar';
  if (path === '/minijogos' || path === '/jogos' || path.startsWith('/minijogos/'))
    return 'minijogos';
  return null;
}

/** Atalho "Explorar" do celular: o Brasil, onde estão estados e estádios. */
export const EXPLORE_PATH = countryPath('BR');
