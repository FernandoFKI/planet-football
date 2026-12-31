/**
 * Ordem e custo da fila de importação (função pura, usada pelo `import:queue`, pelo
 * README e pelos testes).
 */
import { CATALOG, type CatalogEntry } from '../integrations/catalog/leagueCatalog';
import { rulesForSlug } from '../integrations/catalog/rules';
import { estimateCalls } from './seasonImport';

export interface QueueEntry {
  entry: CatalogEntry;
  /** A importação faz a chamada de /standings (grupos ou conferências). */
  standings: boolean;
  calls: number;
}

/** Competições com grupos (Libertadores, 2ª fase da Série C) ou grupos por pertença. */
const hasGroups = (slug: string, season: string) => !!rulesForSlug(slug, season).groups;

export function queueEntries(opts: { all?: boolean; only?: string[]; season?: string } = {}) {
  const season = opts.season ?? '2024';
  return CATALOG.filter((e) => e.phase > 0)
    .filter((e) => (opts.only?.length ? opts.only.includes(e.slug) : opts.all || e.phase === 2))
    .sort((a, b) => a.priority - b.priority)
    .map((entry): QueueEntry => {
      const standings = hasGroups(entry.slug, season);
      return { entry, standings, calls: estimateCalls({ details: entry.details, standings }) };
    });
}

/** Dias de cota gratuita (100/dia, usando `perDay`) para importar a fila. */
export const quotaDays = (entries: QueueEntry[], perDay = 95) =>
  Math.ceil(entries.reduce((n, e) => n + e.calls, 0) / perDay);
