/**
 * Países que já têm divisões internas no globo (Natural Earth admin-1, gerados por
 * `scripts/build-br-states.mjs` e `scripts/build-regions.mjs`). Fica separado de
 * regions.ts para o App perguntar "tem regiões?" sem baixar o topojson-client
 * (modo leve). Cada arquivo só é baixado quando o país é aberto.
 */
export const REGION_SOURCES: Record<string, string> = {
  BR: 'br-states',
  // Europa (etapa c/d): Inglaterra nas 9 regiões; Escócia, Gales e Irlanda do Norte inteiros
  GB: 'gb-regions',
  ES: 'es-regions',
  IT: 'it-regions',
  DE: 'de-regions',
  FR: 'fr-regions',
  // América do Sul (Libertadores, etapa e)
  AR: 'ar-regions',
  UY: 'uy-regions',
  CL: 'cl-regions',
  CO: 'co-regions',
  PE: 'pe-regions',
  EC: 'ec-regions',
  PY: 'py-regions',
  BO: 'bo-regions',
  VE: 've-regions',
  // Mundo — fase 2: MLS (EUA e Canadá) e Saudi Pro League
  US: 'us-regions',
  CA: 'ca-regions',
  SA: 'sa-regions',
};

export const hasRegions = (iso2: string | null | undefined) => !!iso2 && iso2 in REGION_SOURCES;

/** Como cada país chama a sua divisão de 1º nível: [singular, plural]. */
const NOUNS: Record<string, [string, string]> = {
  BR: ['estado', 'estados'],
  DE: ['estado', 'estados'],
  US: ['estado', 'estados'],
  CA: ['província', 'províncias'],
  SA: ['província', 'províncias'],
  VE: ['estado', 'estados'],
  GB: ['região', 'regiões'],
  IT: ['região', 'regiões'],
  FR: ['região', 'regiões'],
  CL: ['região', 'regiões'],
  PE: ['região', 'regiões'],
  ES: ['comunidade autônoma', 'comunidades autônomas'],
  AR: ['província', 'províncias'],
  EC: ['província', 'províncias'],
  UY: ['departamento', 'departamentos'],
  CO: ['departamento', 'departamentos'],
  PY: ['departamento', 'departamentos'],
  BO: ['departamento', 'departamentos'],
};

/** "estado"/"estados" no Brasil, "região"/"regiões" na Inglaterra... (padrão: região). */
export function regionNoun(iso2: string | null | undefined, plural = false): string {
  const n = (iso2 && NOUNS[iso2]) || ['região', 'regiões'];
  return plural ? n[1] : n[0];
}

/** Gênero da palavra, para "um estado" / "uma região". */
export const regionArticle = (iso2: string | null | undefined) =>
  ['BR', 'DE', 'US', 'VE', 'UY', 'CO', 'PY', 'BO'].includes(iso2 ?? '') ? 'um' : 'uma';
