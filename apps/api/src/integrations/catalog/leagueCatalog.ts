/**
 * Catálogo das competições que o site conhece: nome em português, país, tipo
 * (liga, copa, estadual, continental), prioridade de importação e como achá-las
 * na API-Football.
 *
 * IDs da API-Football: ficam em `data/league-ids.json`, com a fonte de cada um.
 * Só entram ali os IDs conferidos (ou os que já estavam no projeto, marcados
 * `verified: false`); os outros são achados por `npm run leagues:discover`, que
 * consulta GET /leagues?country=… (1 chamada por país, com cache) e grava o ID.
 *
 * Sem ID gravado, a competição ainda é reconhecida pelo nome e pelo país que o
 * provedor manda (`aliases`/`exclude`), para que as regras dela valham mesmo se a
 * importação for feita direto com `--league <id>`.
 */
import { readFileSync } from 'node:fs';
import { normalizeName } from '../../ingestion/location';

export type CompetitionKind = 'LEAGUE' | 'CUP' | 'STATE' | 'CONTINENTAL';

export interface CatalogEntry {
  slug: string;
  /** Nome no site. */
  name: string;
  /** ISO 3166-1 alfa-2 do país; null nas continentais. */
  country: string | null;
  /** País como a API-Football escreve (parâmetro `country` do /leagues). */
  providerCountry: string;
  /**
   * Nomes possíveis no provedor, normalizados (sem acento, minúsculas): a
   * competição casa quando o nome do provedor tem todas as palavras de um deles.
   */
  aliases: string[];
  /** Palavras que descartam o candidato (ex.: "women", "u20", "a2"). */
  exclude: string[];
  kind: CompetitionKind;
  /** Divisão (1 = principal); copas e estaduais ficam sem. */
  tier: number | null;
  /** Etapa do roadmap: 1 = "Mundo" (5 ligas e Libertadores), 2 = "Mundo — fase 2". */
  phase: 0 | 1 | 2;
  /** Ordem recomendada de importação (menor primeiro). */
  priority: number;
  /** Partidas com detalhes (eventos, estatísticas, escalações) na importação padrão. */
  details: number;
}

/** Sub-20, feminino, base e afins: nunca são a competição principal. */
const YOUTH = [
  'women',
  'feminino',
  'feminina',
  'femenina', // "CONMEBOL Libertadores Femenina", "Liga F" da Espanha
  'feminine',
  'u17',
  'u18',
  'u19',
  'u20',
  'u21',
  'u23',
  'sub',
  'youth',
  'reserves',
];
/** Estaduais: só a primeira divisão. */
const STATE_EXCLUDE = [...YOUTH, 'a2', 'a3', 'a4', '2', '3', 'b', 'c', 'serie', 'copa', 'super'];

const e = (entry: Omit<CatalogEntry, 'exclude'> & { exclude?: string[] }): CatalogEntry => ({
  ...entry,
  exclude: entry.exclude ?? YOUTH,
});

export const CATALOG: CatalogEntry[] = [
  // ─── Brasil ───
  e({
    slug: 'brasileirao',
    name: 'Brasileirão Série A',
    country: 'BR',
    providerCountry: 'Brazil',
    aliases: ['serie a'],
    kind: 'LEAGUE',
    tier: 1,
    phase: 0,
    priority: 0,
    details: 40,
  }),
  e({
    slug: 'serie-b',
    name: 'Brasileirão Série B',
    country: 'BR',
    providerCountry: 'Brazil',
    aliases: ['serie b'],
    kind: 'LEAGUE',
    tier: 2,
    phase: 2,
    priority: 1,
    details: 40,
  }),
  e({
    slug: 'serie-c',
    name: 'Brasileirão Série C',
    country: 'BR',
    providerCountry: 'Brazil',
    aliases: ['serie c'],
    kind: 'LEAGUE',
    tier: 3,
    phase: 2,
    priority: 12,
    details: 20,
  }),
  e({
    slug: 'copa-do-brasil',
    name: 'Copa do Brasil',
    country: 'BR',
    providerCountry: 'Brazil',
    aliases: ['copa do brasil'],
    kind: 'CUP',
    tier: null,
    phase: 2,
    priority: 4,
    details: 40,
  }),
  ...(
    [
      ['paulistao', 'Paulistão', ['paulista'], 5, 20],
      ['carioca', 'Campeonato Carioca', ['carioca'], 13, 10],
      ['mineiro', 'Campeonato Mineiro', ['mineiro'], 14, 10],
      ['gaucho', 'Gauchão', ['gaucho'], 15, 10],
      ['paranaense', 'Campeonato Paranaense', ['paranaense'], 16, 10],
      ['pernambucano', 'Campeonato Pernambucano', ['pernambucano'], 17, 10],
      ['baiano', 'Campeonato Baiano', ['baiano'], 18, 10],
      ['cearense', 'Campeonato Cearense', ['cearense'], 19, 10],
    ] as const
  ).map(([slug, name, aliases, priority, details]) =>
    e({
      slug,
      name,
      country: 'BR',
      providerCountry: 'Brazil',
      aliases: [...aliases],
      exclude: STATE_EXCLUDE,
      kind: 'STATE',
      tier: null,
      phase: 2,
      priority,
      details,
    }),
  ),

  // ─── Inglaterra ───
  e({
    slug: 'premier-league',
    name: 'Premier League',
    country: 'GB',
    providerCountry: 'England',
    aliases: ['premier league'],
    exclude: [...YOUTH, 'non', 'league 2', 'cup'],
    kind: 'LEAGUE',
    tier: 1,
    phase: 1,
    priority: 0,
    details: 40,
  }),
  e({
    slug: 'championship',
    name: 'Championship',
    country: 'GB',
    providerCountry: 'England',
    aliases: ['championship'],
    exclude: [...YOUTH, 'national', 'trophy'],
    kind: 'LEAGUE',
    tier: 2,
    phase: 2,
    priority: 3,
    details: 40,
  }),
  e({
    slug: 'league-one',
    name: 'League One',
    country: 'GB',
    providerCountry: 'England',
    aliases: ['league one'],
    kind: 'LEAGUE',
    tier: 3,
    phase: 2,
    priority: 10,
    details: 20,
  }),
  e({
    slug: 'league-two',
    name: 'League Two',
    country: 'GB',
    providerCountry: 'England',
    aliases: ['league two'],
    kind: 'LEAGUE',
    tier: 4,
    phase: 2,
    priority: 11,
    details: 20,
  }),

  // ─── Espanha, Itália, Alemanha, França ───
  e({
    slug: 'la-liga',
    name: 'La Liga',
    country: 'ES',
    providerCountry: 'Spain',
    aliases: ['la liga'],
    kind: 'LEAGUE',
    tier: 1,
    phase: 1,
    priority: 30,
    details: 40,
  }),
  e({
    slug: 'laliga-hypermotion',
    name: 'LaLiga Hypermotion',
    country: 'ES',
    providerCountry: 'Spain',
    // o provedor chama de "Segunda División" (a RFEF tem outras: "Segunda División RFEF")
    aliases: ['segunda division', 'laliga hypermotion', 'laliga2'],
    exclude: [...YOUTH, 'rfef', 'b'],
    kind: 'LEAGUE',
    tier: 2,
    phase: 2,
    priority: 7,
    details: 30,
  }),
  e({
    slug: 'serie-a-italia',
    name: 'Serie A',
    country: 'IT',
    providerCountry: 'Italy',
    aliases: ['serie a'],
    kind: 'LEAGUE',
    tier: 1,
    phase: 1,
    priority: 31,
    details: 40,
  }),
  e({
    slug: 'bundesliga',
    name: 'Bundesliga',
    country: 'DE',
    providerCountry: 'Germany',
    aliases: ['bundesliga'],
    exclude: [...YOUTH, '2', '3'],
    kind: 'LEAGUE',
    tier: 1,
    phase: 1,
    priority: 32,
    details: 40,
  }),
  e({
    slug: 'ligue-1',
    name: 'Ligue 1',
    country: 'FR',
    providerCountry: 'France',
    aliases: ['ligue 1'],
    kind: 'LEAGUE',
    tier: 1,
    phase: 1,
    priority: 33,
    details: 40,
  }),
  e({
    slug: 'ligue-2',
    name: 'Ligue 2',
    country: 'FR',
    providerCountry: 'France',
    aliases: ['ligue 2'],
    kind: 'LEAGUE',
    tier: 2,
    phase: 2,
    priority: 8,
    details: 30,
  }),

  // ─── Arábia Saudita e Estados Unidos/Canadá ───
  e({
    slug: 'saudi-pro-league',
    name: 'Saudi Pro League',
    country: 'SA',
    providerCountry: 'Saudi-Arabia',
    aliases: ['pro league'],
    kind: 'LEAGUE',
    tier: 1,
    phase: 2,
    priority: 9,
    details: 30,
  }),
  e({
    slug: 'mls',
    name: 'MLS',
    country: 'US',
    providerCountry: 'USA',
    aliases: ['major league soccer'],
    exclude: [...YOUTH, 'next', 'all', 'star'],
    kind: 'LEAGUE',
    tier: 1,
    phase: 2,
    priority: 6,
    details: 40,
  }),

  // ─── Continentais ───
  e({
    slug: 'champions-league',
    name: 'Champions League',
    country: null,
    providerCountry: 'World',
    aliases: ['uefa champions league'],
    exclude: [...YOUTH, 'afc', 'caf', 'concacaf', 'ofc'],
    kind: 'CONTINENTAL',
    tier: null,
    phase: 2,
    priority: 2,
    details: 40,
  }),
  e({
    slug: 'libertadores',
    name: 'Copa Libertadores',
    country: null,
    providerCountry: 'World',
    aliases: ['libertadores'],
    kind: 'CONTINENTAL',
    tier: null,
    phase: 1,
    priority: 34,
    details: 40,
  }),
];

export const catalogEntry = (slug: string) => CATALOG.find((c) => c.slug === slug) ?? null;

// ─────────────── IDs (data/league-ids.json) ───────────────

export interface LeagueIdRecord {
  apiFootball: string;
  /** Conferido numa fonte pública ou pelo descobridor (`leagues:discover`). */
  verified: boolean;
  source: string;
}

export const LEAGUE_IDS_FILE = new URL('./data/league-ids.json', import.meta.url);

export function readLeagueIds(
  file: URL | string = LEAGUE_IDS_FILE,
): Record<string, LeagueIdRecord> {
  return JSON.parse(readFileSync(file, 'utf8'));
}

let ids: Record<string, LeagueIdRecord> | null = null;
const leagueIds = () => (ids ??= readLeagueIds());

/** Para testes: troca os IDs carregados (null volta ao arquivo). */
export function setLeagueIdsForTests(value: Record<string, LeagueIdRecord> | null) {
  ids = value;
}

/** ID da competição na API-Football (null: ainda não descoberto). */
export const apiFootballId = (slug: string) => leagueIds()[slug]?.apiFootball ?? null;

export const idRecord = (slug: string) => leagueIds()[slug] ?? null;

// ─────────────── casamento pelo nome do provedor ───────────────

const words = (s: string) => normalizeName(s).split(' ').filter(Boolean);

/**
 * O nome do provedor casa com a entrada? Precisa ter todas as palavras de um dos
 * apelidos e nenhuma das palavras proibidas. Devolve a "sobra" (palavras a mais),
 * para preferir o nome mais justo; null quando não casa.
 */
export function nameMatch(entry: CatalogEntry, providerName: string): number | null {
  const got = words(providerName);
  if (entry.exclude.some((x) => got.includes(x))) return null;
  let best: number | null = null;
  // o nome do site também vale (a competição é gravada com ele: "Paulistão", "Gauchão")
  for (const alias of [...entry.aliases, ...(entry.name ? [entry.name] : [])]) {
    const need = words(alias);
    if (need.every((w) => got.includes(w))) {
      const extra = got.length - need.length;
      best = best === null ? extra : Math.min(best, extra);
    }
  }
  return best;
}

const sameCountry = (entry: CatalogEntry, countryName: string | null | undefined) =>
  !!countryName && normalizeName(countryName) === normalizeName(entry.providerCountry);

/**
 * Entrada do catálogo de uma competição gravada: pelo ID da API-Football; sem ele,
 * pelo nome e pelo país do provedor (`countryName` em inglês, como a API manda, ou
 * o ISO alfa-2 do banco em `countryCode`).
 */
export function findCatalogEntry(c: {
  provider: string;
  externalId: string;
  name?: string | null;
  countryName?: string | null;
  countryCode?: string | null;
}): CatalogEntry | null {
  if (c.provider === 'api-football') {
    const all = leagueIds();
    const slug = Object.keys(all).find((s) => all[s].apiFootball === c.externalId);
    if (slug) return catalogEntry(slug);
  }
  if (!c.name) return null;
  const candidates = CATALOG.filter((entry) => {
    // competição com ID gravado só casa pelo ID (evita "Serie A" da Itália virar o Brasileirão)
    if (c.provider === 'api-football' && apiFootballId(entry.slug)) return false;
    if (entry.country === null) return c.countryCode == null && nameMatch(entry, c.name!) !== null;
    const country = c.countryCode
      ? c.countryCode === entry.country
      : sameCountry(entry, c.countryName);
    return country && nameMatch(entry, c.name!) !== null;
  });
  candidates.sort((a, b) => nameMatch(a, c.name!)! - nameMatch(b, c.name!)!);
  return candidates[0] ?? null;
}

/**
 * Nome do site para gravar a competição: o do catálogo, quando o nome do
 * provedor é praticamente o mesmo ("Paulista - A1" → "Paulistão"). Nome muito
 * diferente (dados de teste, edição especial) fica como veio.
 */
export function catalogDisplayName(c: Parameters<typeof findCatalogEntry>[0]): string | null {
  const entry = findCatalogEntry(c);
  if (!entry || !c.name) return null;
  const extra = nameMatch(entry, c.name);
  return extra !== null && extra <= 1 ? entry.name : null;
}
