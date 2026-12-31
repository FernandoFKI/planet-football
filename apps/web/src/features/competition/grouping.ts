/**
 * Lista de campeonatos agrupada para menus e filtros: continentais primeiro, depois
 * o Brasil e os outros países em ordem alfabética; dentro do país, ligas pela
 * divisão, depois copas e estaduais. Busca sem acento por nome ou país. Função pura.
 */
import type { CompetitionKind, CompetitionSummaryDTO } from '@pf/shared';

export type KindFilter = 'todos' | 'ligas' | 'copas' | 'estaduais' | 'continentais';

export const KIND_FILTERS: { value: KindFilter; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'ligas', label: 'Ligas' },
  { value: 'copas', label: 'Copas' },
  { value: 'estaduais', label: 'Estaduais' },
  { value: 'continentais', label: 'Continentais' },
];

const KIND_OF_FILTER: Record<Exclude<KindFilter, 'todos'>, CompetitionKind> = {
  ligas: 'LEAGUE',
  copas: 'CUP',
  estaduais: 'STATE',
  continentais: 'CONTINENTAL',
};

/** Rótulo curto do tipo, para a linha de baixo de cada item. */
export const KIND_LABEL: Record<CompetitionKind, string> = {
  LEAGUE: 'Liga',
  CUP: 'Copa',
  STATE: 'Estadual',
  CONTINENTAL: 'Continental',
};

const KIND_ORDER: Record<CompetitionKind, number> = { LEAGUE: 0, CUP: 1, STATE: 2, CONTINENTAL: 3 };

export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export interface CompetitionSection {
  /** "continentais", "BR", "GB"... */
  key: string;
  title: string;
  items: CompetitionSummaryDTO[];
}

export function groupCompetitions(
  list: CompetitionSummaryDTO[],
  query = '',
  kind: KindFilter = 'todos',
): CompetitionSection[] {
  const q = fold(query);
  const wanted = kind === 'todos' ? null : KIND_OF_FILTER[kind];
  const filtered = list.filter(
    (c) =>
      (!wanted || c.kind === wanted) &&
      (!q || fold(c.name).includes(q) || (c.country && fold(c.country.name).includes(q))),
  );
  const sections = new Map<string, CompetitionSection>();
  for (const c of filtered) {
    const key = c.kind === 'CONTINENTAL' || !c.country ? 'continentais' : c.country.code;
    const title = key === 'continentais' ? 'Continentais' : c.country!.name;
    if (!sections.has(key)) sections.set(key, { key, title, items: [] });
    sections.get(key)!.items.push(c);
  }
  for (const s of sections.values())
    s.items.sort(
      (a, b) =>
        KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
        (a.tier ?? 99) - (b.tier ?? 99) ||
        a.name.localeCompare(b.name, 'pt-BR'),
    );
  const rank = (s: CompetitionSection) => (s.key === 'continentais' ? 0 : s.key === 'BR' ? 1 : 2);
  return [...sections.values()].sort(
    (a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, 'pt-BR'),
  );
}

/** Tipos que existem na lista (o filtro só mostra os que têm algum campeonato). */
export function presentKinds(list: CompetitionSummaryDTO[]): KindFilter[] {
  const kinds = new Set(list.map((c) => c.kind));
  return KIND_FILTERS.filter(
    (f) =>
      f.value === 'todos' || kinds.has(KIND_OF_FILTER[f.value as Exclude<KindFilter, 'todos'>]),
  ).map((f) => f.value);
}
