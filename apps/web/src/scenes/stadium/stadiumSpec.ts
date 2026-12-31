import type { StadiumDTO, StadiumType } from '@pf/shared';
import { luminance } from '../../utils/color';
import { findPreset, type StadiumPreset } from './presets';

export { luminance };

/**
 * Parâmetros do estádio procedural (ARCHITECTURE.md, "Estádio procedural").
 * Unidade: 1 = 10 m. Origem no centro do campo; x ao longo do campo, z na largura.
 * O campo tem 10,5 × 6,8 (105 m × 68 m, medida recomendada pela FIFA).
 */
export const PITCH = { length: 10.5, width: 6.8 };

/** Famílias de estádio: cada uma tem planta, cobertura e entorno próprios. */
export type Archetype = 'arena' | 'classic' | 'english' | 'athletics' | 'small';

export const ARCHETYPE_LABELS: Record<Archetype, string> = {
  arena: 'Arena moderna',
  classic: 'Estádio clássico de concreto',
  english: 'Estádio inglês',
  athletics: 'Estádio com pista de atletismo',
  small: 'Estádio de interior',
};

/** Planta da bacia: oval (superelipse), retangular de cantos arredondados ou em volta da pista. */
export type Plan = 'oval' | 'rect' | 'track';
/** ring = cobertura contínua; stands = um telhado por tribuna; main = só a tribuna principal. */
export type RoofKind = 'none' | 'ring' | 'stands' | 'main';
export type FacadeKind = 'panels' | 'pillars' | 'brick' | 'plain';
/** towers = 4 torres; ring = anel na cobertura; rim = postes no alto do anel; roof = faixa no telhado; poles = postes baixos. */
export type LightsKind = 'towers' | 'ring' | 'rim' | 'roof' | 'poles';
/** hung = telões presos na cobertura; end = telão atrás de um gol; corner = no canto; board = placar simples. */
export type ScreenKind = 'hung' | 'end' | 'corner' | 'board';
/** Corte da grama: faixas, xadrez ou faixas largas. */
export type Mowing = 'stripes' | 'checker' | 'wide';

/** Lados do campo. A tribuna principal (túnel e bancos) fica em z negativo. */
export type StandSide = 'main' | 'opposite' | 'left' | 'right';
export const SIDES: StandSide[] = ['main', 'opposite', 'left', 'right'];

export interface TierSpec {
  /** Degraus do anel. Cada degrau desenhado vale ~1,5 fileira real. */
  rows: number;
  /** Profundidade de cada degrau. */
  step: number;
  /** Altura de cada degrau: maior = anel mais íngreme. */
  rise: number;
}

export interface StandSpec {
  tiers: TierSpec[];
  roof: 'none' | 'cantilever' | 'gable';
}

export interface StadiumColors {
  /** Cadeiras do anel ímpar (cor do clube que aparece no fundo claro). */
  seat: string;
  /** Cadeiras do anel par, faixas e detalhes. */
  accent: string;
  /** Estrutura (concreto, metal): a cor predominante do preset. */
  structure: string;
  roof: string;
  /** Fachada: cor do clube, como já era nas paredes de fora. */
  facade: string;
}

export interface StadiumSpec {
  archetype: Archetype;
  /** Preset de estádio conhecido que deu a forma (id), ou null. */
  preset: string | null;
  plan: Plan;
  /** Distância da linha lateral e da linha de fundo até a primeira fileira. */
  clearSide: number;
  clearEnd: number;
  /** Raio dos cantos na planta retangular. */
  cornerRadius: number;
  /** Anéis da bacia contínua (arena, clássico, pista). */
  tiers: TierSpec[];
  /** Tribunas separadas (inglês, interior). null = bacia contínua. */
  stands: Record<StandSide, StandSpec | null> | null;
  /** Ferradura: a bacia não fecha atrás de um dos gols. */
  openEnd: boolean;
  /** Tribunas separadas com os 4 cantos fechados (estádio inglês grande). */
  cornerStands: boolean;
  roof: RoofKind;
  /** Fração da profundidade da arquibancada coberta (0 a 1). */
  roofCover: number;
  facade: FacadeKind;
  lights: LightsKind;
  screen: ScreenKind;
  mowing: Mowing;
  colors: StadiumColors;
  /** Semente para as variações (entorno, faixas de cadeira): o mesmo estádio sai sempre igual. */
  seed: number;
}

export interface StadiumSpecInput {
  name?: string | null;
  capacity?: number | null;
  stadiumType: StadiumType;
  hasRoof: boolean;
  /** Código do país do seed ("BR", "GB"). */
  countryCode?: string | null;
  /** Estilo explícito (campo opcional; hoje não vem da API). */
  style?: Archetype | null;
  colors: { primary: string | null; secondary: string | null };
}

const FALLBACK_SEAT = '#5E89AC';

/** Capacidade típica de cada porte, quando o provedor não informa. */
const CAPACITY_BY_TYPE: Record<StadiumType, number> = {
  SMALL: 10_000,
  MEDIUM: 28_000,
  LARGE: 50_000,
  ARENA: 65_000,
};

/** Hash estável (FNV-1a) do nome: semente das variações. */
export function hashName(name: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const tier = (rows: number, rise = 0.065, step = 0.12): TierSpec => ({ rows, step, rise });

/**
 * Escolhe a família do estádio: preset conhecido → estilo explícito → país e
 * porte. Ingleses grandes e cobertos viram arena (Emirates, Tottenham).
 */
export function chooseArchetype(input: StadiumSpecInput, preset: StadiumPreset | null): Archetype {
  if (preset) return preset.archetype;
  if (input.style) return input.style;
  const capacity = input.capacity ?? CAPACITY_BY_TYPE[input.stadiumType];
  if (input.countryCode === 'GB') return capacity >= 55_000 && input.hasRoof ? 'arena' : 'english';
  if (capacity < 15_000) return 'small';
  if (input.hasRoof) return 'arena';
  if (input.stadiumType === 'ARENA') return 'arena';
  return 'classic';
}

function bowlTiers(archetype: Archetype, capacity: number): TierSpec[] {
  switch (archetype) {
    case 'arena':
      if (capacity >= 60_000) return [tier(11), tier(9, 0.075), tier(11, 0.09)];
      if (capacity >= 45_000) return [tier(12), tier(13, 0.085)];
      return [tier(11), tier(10, 0.085)];
    case 'classic':
      if (capacity >= 60_000) return [tier(15), tier(17, 0.085)];
      if (capacity >= 35_000) return [tier(13), tier(12, 0.085)];
      return [tier(14, 0.07)];
    case 'athletics':
      return [tier(14), tier(12, 0.085)];
    default:
      return [tier(10)];
  }
}

/**
 * Tribunas do estádio inglês pela capacidade: até ~25 mil, um anel; depois, dois
 * anéis nas laterais; a partir de ~70 mil, três. As fileiras crescem com a raiz
 * da capacidade (a área de arquibancada cresce com o quadrado da altura).
 */
export function englishStands(capacity: number): Record<StandSide, StandSpec> {
  const k = Math.min(2.1, Math.max(0.75, Math.sqrt(capacity / 30_000)));
  const rows = (base: number) => Math.round(Math.min(19, Math.max(6, base * k)));
  const stand = (...tiers: TierSpec[]): StandSpec => ({ tiers, roof: 'cantilever' });
  if (capacity < 25_000)
    return {
      main: stand(tier(rows(11))),
      opposite: stand(tier(rows(10))),
      left: stand(tier(rows(9))),
      right: stand(tier(rows(9))),
    };
  if (capacity < 70_000)
    return {
      main: stand(tier(rows(9)), tier(rows(8), 0.085)),
      opposite: stand(tier(rows(9)), tier(rows(7), 0.08)),
      // um dos fundos costuma ser o "kop": um anel só, alto e íngreme
      left: stand(tier(rows(12), 0.075)),
      right: capacity >= 45_000 ? stand(tier(rows(9)), tier(rows(6), 0.08)) : stand(tier(rows(9))),
    };
  return {
    main: stand(tier(rows(8)), tier(rows(7), 0.08), tier(rows(7), 0.09)),
    opposite: stand(tier(rows(8)), tier(rows(7), 0.08), tier(rows(6), 0.09)),
    left: stand(tier(rows(8)), tier(rows(8), 0.085)),
    right: stand(tier(rows(8)), tier(rows(8), 0.085)),
  };
}

/** Estádio inglês grande fecha os cantos (Old Trafford, St James' Park). */
export const ENGLISH_CORNERS_FROM = 40_000;

function standsFor(archetype: Archetype, capacity: number, seed: number) {
  if (archetype === 'english') return englishStands(capacity);
  // interior: tribuna social coberta, gerais dos outros lados; um fundo às vezes vazio
  const fourSides = capacity >= 12_000 || seed % 3 !== 0;
  return {
    main: { tiers: [tier(9, 0.07)], roof: seed % 2 ? 'gable' : 'cantilever' },
    opposite: { tiers: [tier(8)], roof: 'none' },
    left: { tiers: [tier(6)], roof: 'none' },
    right: fourSides ? { tiers: [tier(5)], roof: 'none' } : null,
  } satisfies Record<StandSide, StandSpec | null>;
}

const STRUCTURE: Record<Archetype, string> = {
  arena: '#C9CED2',
  classic: '#D2CEC4',
  english: '#C6C1B8',
  athletics: '#CFCCC4',
  small: '#D8D2C4',
};

/** Escurece/clareia um hex (amount > 0 escurece). Sem depender do three. */
export function shadeHex(hex: string, amount: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  const f = 1 - amount;
  const ch = (v: number) =>
    Math.max(0, Math.min(255, Math.round(amount >= 0 ? v * f : v + (255 - v) * -amount)));
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(ch);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1).toUpperCase();
}

function clubColors(colors: StadiumSpecInput['colors']) {
  // Cadeiras brancas somem no fundo claro: troca pela cor secundária.
  const primary = colors.primary ?? FALLBACK_SEAT;
  const secondary = colors.secondary ?? FALLBACK_SEAT;
  const seat = luminance(primary) > 0.8 && luminance(secondary) < 0.8 ? secondary : primary;
  const accent = seat === primary ? secondary : primary;
  return { seat, accent };
}

export function stadiumSpec(input: StadiumSpecInput): StadiumSpec {
  const preset = input.name ? findPreset(input.name, input.countryCode) : null;
  const archetype = chooseArchetype(input, preset);
  const capacity = input.capacity ?? CAPACITY_BY_TYPE[input.stadiumType];
  const seed = hashName(input.name ?? input.stadiumType);
  const { seat, accent } = clubColors(input.colors);

  const plan: Plan =
    preset?.plan ??
    (archetype === 'athletics' ? 'track' : archetype === 'classic' ? 'oval' : 'rect');
  const separate = archetype === 'english' || archetype === 'small';
  const clear = {
    arena: [0.75, 0.95],
    classic: [0.9, 1.1],
    english: [0.45, 0.6],
    athletics: [0.3, 0.3],
    small: [0.55, 0.7],
  }[archetype];

  const roof: RoofKind =
    preset?.roof ??
    (archetype === 'arena' || archetype === 'athletics'
      ? 'ring'
      : archetype === 'english'
        ? 'stands'
        : archetype === 'small'
          ? 'main'
          : input.hasRoof
            ? 'ring'
            : 'none');

  const facade: FacadeKind =
    preset?.facade ??
    ({
      arena: 'panels',
      classic: 'pillars',
      english: 'brick',
      athletics: 'pillars',
      small: 'plain',
    }[archetype] as FacadeKind);

  const lights: LightsKind =
    preset?.lights ??
    (roof === 'ring'
      ? 'ring'
      : archetype === 'english'
        ? 'roof'
        : archetype === 'small'
          ? 'poles'
          : 'towers');

  const screen: ScreenKind =
    preset?.screen ??
    ({ arena: 'hung', classic: 'end', english: 'corner', athletics: 'end', small: 'board' }[
      archetype
    ] as ScreenKind);

  const structure = preset?.structure ?? STRUCTURE[archetype];
  const stands = separate ? (preset?.stands ?? standsFor(archetype, capacity, seed)) : null;

  return {
    archetype,
    preset: preset?.id ?? null,
    plan,
    clearSide: preset?.clearSide ?? clear[0],
    clearEnd: preset?.clearEnd ?? clear[1],
    cornerRadius: preset?.cornerRadius ?? (archetype === 'arena' ? 1.5 : 1.2),
    tiers: preset?.tiers ?? bowlTiers(archetype, capacity),
    stands,
    openEnd: preset?.openEnd ?? false,
    cornerStands:
      archetype === 'english' &&
      (preset?.cornerStands ?? (!preset?.stands && capacity >= ENGLISH_CORNERS_FROM)),
    roof: separate && roof === 'ring' ? 'stands' : roof,
    roofCover: preset?.roofCover ?? (archetype === 'arena' ? 0.92 : 0.85),
    facade,
    lights,
    screen,
    mowing: preset?.mowing ?? (['stripes', 'stripes', 'checker', 'wide'] as Mowing[])[seed % 4],
    colors: {
      seat,
      accent,
      structure,
      roof:
        preset?.roofColor ??
        (archetype === 'english' ? '#9FA9B0' : archetype === 'small' ? '#B8BEC2' : '#EEF1F2'),
      facade: preset?.facadeTone === 'structure' ? shadeHex(structure, 0.12) : seat,
    },
    seed,
  };
}

/** Atalho para os componentes: spec a partir do DTO do estádio. */
export function specForStadium(stadium: StadiumDTO): StadiumSpec {
  const home = stadium.clubs[0];
  return stadiumSpec({
    name: stadium.name,
    capacity: stadium.capacity,
    stadiumType: stadium.stadiumType,
    hasRoof: stadium.hasRoof,
    countryCode: stadium.countryCode,
    colors: { primary: home?.primaryColor ?? null, secondary: home?.secondaryColor ?? null },
  });
}

/**
 * Texto do rodapé do estádio em tela cheia. "Modelo do estádio" só quando o
 * .glb próprio carregou: carregando ou com erro, aparece o ilustrativo.
 */
export function stadiumCaption({
  modelShown,
  preset,
  archetype,
}: {
  modelShown: boolean;
  preset: boolean;
  archetype: Archetype | null;
}) {
  if (modelShown) return 'Modelo do estádio';
  if (preset) return 'Forma aproximada do estádio, nas cores do clube';
  return `Modelo ilustrativo de ${(archetype ? ARCHETYPE_LABELS[archetype] : 'estádio').toLowerCase()}, nas cores do clube`;
}
