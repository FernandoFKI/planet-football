/**
 * Regras de cada competição, por temporada: faixas da tabela (acesso, playoff,
 * rebaixamento, vagas), desempate, grupos e mata-mata. Cada regra diz de onde
 * veio (`sources`) e se está conferida (`*Status`).
 *
 * - `confirmado`: conferido no regulamento oficial, ou num resumo que cita o
 *   regulamento da temporada (o link está em `sources`).
 * - `fonte secundária`: só achei em fonte secundária que não cita o regulamento.
 * - `a confirmar`: sem fonte; vale o critério padrão (pontos, vitórias, saldo,
 *   gols) e a tela avisa.
 *
 * Ligas e copas nacionais/continentais ficam aqui; os estaduais, cujo regulamento
 * muda todo ano, ficam em `data/estaduais.json` (mesmo formato, validado ao
 * carregar). Temporada sem regra: vale a regra `default` da competição, senão o
 * critério padrão "a confirmar".
 */
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import type { StandingZone, StandingZoneInfo } from '@pf/shared';
import type { DrawRule } from '../../domain/cup';
import type { RoundStage } from '../../domain/rounds';
import { BRAZIL_TIEBREAKS, DEFAULT_TIEBREAKS, type Tiebreak } from '../../domain/standings';

export type RuleStatus = 'confirmado' | 'fonte secundária' | 'a confirmar';

export interface GroupRules {
  /**
   * `played`: o grupo é quem jogou entre si (Libertadores, 2ª fase da Série C).
   * `membership`: o grupo vem do provedor e a tabela usa todos os jogos do clube
   * na fase (Paulistão e Mineiro, em que se enfrentam os de outros grupos;
   * conferências da MLS).
   */
  mode: 'played' | 'membership';
  /** "Grupo" ou "Conferência" (só para textos). */
  label: string;
  zones: StandingZoneInfo[];
  /** Desempate dentro do grupo (padrão: o da competição). */
  tiebreaks?: Tiebreak[];
}

export interface KnockoutConfig {
  /** Empate por fase (nome em português da fase); padrão: pênaltis. */
  onDraw?: Record<string, DrawRule>;
  /** Fases em série de N jogos (MLS). */
  bestOf?: Record<string, number>;
  /** Frase da tela, embaixo do mata-mata. */
  note: string;
}

export interface CompetitionRules {
  zones: StandingZoneInfo[];
  zonesStatus: RuleStatus;
  tiebreaks: Tiebreak[];
  tiebreakStatus: RuleStatus;
  groups?: GroupRules;
  knockout?: KnockoutConfig;
  /** Fases que contam na tabela geral (padrão: só os pontos corridos). */
  tableStages?: RoundStage[];
  /** Onde cada regra foi conferida. */
  sources: string[];
  /** Avisos para a tela e para quem mantém (o que ficou de fora, o que falta conferir). */
  notes?: string[];
}

export interface CompetitionFormat {
  /** Regra de cada temporada ("2024" = 2024 ou 2024/25, como o provedor chama). */
  seasons: Record<string, CompetitionRules>;
  /** Vale para temporadas sem regra própria (só quando a regra não muda de ano a ano). */
  default?: CompetitionRules;
}

// ─────────────── faixas ───────────────

const zone = (
  level: StandingZone,
  label: string,
  text: string,
  from: number,
  to = from,
): StandingZoneInfo => ({ zone: level, label, text, from, to });

const champions = (from: number, to: number) =>
  zone('TOP', 'Champions League', 'na zona da Champions League', from, to);
const europa = (at: number) => zone('SECOND', 'Europa League', 'na zona da Europa League', at);
const conference = (at: number) =>
  zone('THIRD', 'Conference League', 'na zona da Conference League', at);
const relegation = (from: number, to: number) =>
  zone('RELEGATION', 'Rebaixamento', 'na zona de rebaixamento', from, to);
/** 16º da Bundesliga, da Ligue 1 e da Ligue 2: playoff contra um time da divisão de baixo. */
const relegationPlayoff = (at: number) =>
  zone('RELEGATION_PLAYOFF', 'Playoff de rebaixamento', 'na zona do playoff de rebaixamento', at);
const promotion = (from: number, to: number) =>
  zone('TOP', 'Acesso direto', 'na zona de acesso direto', from, to);
const promotionPlayoff = (from: number, to: number) =>
  zone('TOP_QUALIFYING', 'Playoff de acesso', 'na zona do playoff de acesso', from, to);

// ─────────────── textos do mata-mata ───────────────

const NO_AWAY_GOAL =
  'Passa quem fizer mais gols no agregado; empatado, vale a disputa de pênaltis (sem gol fora de casa).';

/** Fontes repetidas. */
const SRC = {
  juizFase1: 'Regulamentos de 2024/25 da LFP, da La Liga e da Conmebol, conferidos na etapa Mundo',
  recSerieA2024:
    'CBF, Regulamento Específico da Competição (REC) Brasileiro Série A 2024, art. 15 e §2 (confronto direto não vale com mais de 2 empatados): https://netvasco.com.br/news/noticias16/arquivos/20240229-212757-2-rec--brasileiro-serie-a-2024.pdf',
  efl: 'EFL Handbook 2024/25, Regulation 9 (Method of Determining League Positions): saldo, gols, depois confronto direto (pontos, saldo, gols) — resumo em https://www.goal.com/en/lists/what-happens-wrexham-wycombe-finish-level-points-goal-difference-efl-rules-explained-ryan-reynolds-rob-mcelhenney-promotion/blt363873ebd2fa8f51',
  eflZones:
    'Acesso, playoff e rebaixamento de 2024/25: https://en.wikipedia.org/wiki/2024%E2%80%9325_English_Football_League (Championship 3 sobem e 3 caem; League One 3 sobem e 4 caem; League Two 4 sobem e 2 caem)',
};

const EFL_TIEBREAKS: Tiebreak[] = ['goalDifference', 'goalsFor', 'headToHead', 'headToHeadGoals'];
const LIGUE_TIEBREAKS: Tiebreak[] = [
  'goalDifference',
  'headToHead',
  'headToHeadGoals',
  'goalsFor',
  'awayGoalsFor',
];
const SPAIN_TIEBREAKS: Tiebreak[] = ['headToHead', 'goalDifference', 'goalsFor'];

const eflPlayoffNote =
  'Playoff de acesso: semifinais em ida e volta e final em jogo único; os jogos ficam fora da tabela.';

const confirmed = (
  zones: StandingZoneInfo[],
  tiebreaks: Tiebreak[],
  sources: string[],
  extra: Partial<CompetitionRules> = {},
): CompetitionRules => ({
  zones,
  zonesStatus: 'confirmado',
  tiebreaks,
  tiebreakStatus: 'confirmado',
  sources,
  ...extra,
});

/** Formatos das ligas e copas (os estaduais vêm do JSON). */
const FORMATS: Record<string, CompetitionFormat> = {
  // ─── Brasil ───
  brasileirao: {
    seasons: {},
    default: confirmed(
      [
        zone('TOP', 'Libertadores', 'na zona da Libertadores', 1, 4),
        zone('TOP_QUALIFYING', 'Pré-Libertadores', 'na zona da pré-Libertadores', 5, 6),
        zone('SECOND', 'Sul-Americana', 'na zona da Sul-Americana', 7, 12),
        relegation(17, 20),
      ],
      BRAZIL_TIEBREAKS,
      [SRC.recSerieA2024],
    ),
  },
  'serie-b': {
    seasons: {},
    default: confirmed(
      [zone('TOP', 'Acesso', 'na zona de acesso', 1, 4), relegation(17, 20)],
      BRAZIL_TIEBREAKS,
      [
        'CBF, REC Brasileiro Série B 2024 (06/03/2024): pontos, vitórias, saldo, gols, confronto direto só entre 2, cartões, sorteio; 4 sobem e 4 caem — resumo que cita o REC: https://en.wikipedia.org/wiki/2024_Campeonato_Brasileiro_S%C3%A9rie_B',
      ],
    ),
  },
  'serie-c': {
    seasons: {
      '2024': confirmed(
        [
          zone('TOP', 'Segunda fase', 'na zona de classificação à segunda fase', 1, 8),
          relegation(17, 20),
        ],
        // 1ª fase em turno único: sem confronto direto (art. 16)
        ['wins', 'goalDifference', 'goalsFor'],
        [
          'CBF, REC Brasileiro Série C 2024 (07/03/2024), arts. 16, 20 e 22 — resumo que cita o REC: https://en.wikipedia.org/wiki/2024_Campeonato_Brasileiro_S%C3%A9rie_C',
          'Formato: https://www.goal.com/br/listas/como-funciona-regulamento-serie-c-brasileirao-2024/bltf299c392cf4f495e',
        ],
        {
          groups: {
            mode: 'played',
            label: 'Grupo',
            zones: [
              zone('TOP', 'Acesso à Série B', 'com acesso à Série B (o 1º vai à final)', 1, 2),
            ],
            // 2ª fase (ida e volta): confronto direto só entre 2 (art. 20)
            tiebreaks: ['wins', 'goalDifference', 'goalsFor', 'headToHeadPair'],
          },
          knockout: {
            note: 'Final em ida e volta entre os líderes dos grupos: agregado e, empatado, pênaltis (sem gol fora nem prorrogação).',
          },
          notes: [
            '20 clubes em turno único; os 8 primeiros vão a 2 grupos de 4 (ida e volta) e os 4 últimos caem.',
          ],
        },
      ),
    },
  },
  'copa-do-brasil': {
    seasons: {
      '2024': confirmed(
        [],
        DEFAULT_TIEBREAKS,
        [
          'CBF, REC Copa do Brasil 2024 — resumo que cita o REC: https://en.wikipedia.org/wiki/2024_Copa_do_Brasil',
        ],
        {
          knockout: {
            onDraw: { 'Primeira fase': 'away' },
            note: 'Primeira fase em jogo único: empate classifica o visitante (o mais bem colocado no ranking da CBF). Segunda fase em jogo único, com pênaltis. Da terceira fase à final, ida e volta: agregado e, empatado, pênaltis (sem gol fora).',
          },
        },
      ),
    },
  },

  // ─── Inglaterra ───
  'premier-league': {
    seasons: {
      // 2024/25: a Inglaterra ganhou uma vaga extra na Champions pelo desempenho europeu
      '2024': confirmed(
        [champions(1, 5), europa(6), conference(7), relegation(18, 20)],
        ['goalDifference', 'goalsFor', 'headToHead'],
        [SRC.juizFase1],
      ),
    },
    default: confirmed(
      [champions(1, 4), europa(5), conference(6), relegation(18, 20)],
      ['goalDifference', 'goalsFor', 'headToHead'],
      [SRC.juizFase1],
    ),
  },
  championship: {
    seasons: {
      '2024': confirmed(
        [promotion(1, 2), promotionPlayoff(3, 6), relegation(22, 24)],
        EFL_TIEBREAKS,
        [SRC.efl, SRC.eflZones],
        { knockout: { note: eflPlayoffNote } },
      ),
    },
  },
  'league-one': {
    seasons: {
      '2024': confirmed(
        [promotion(1, 2), promotionPlayoff(3, 6), relegation(21, 24)],
        EFL_TIEBREAKS,
        [SRC.efl, SRC.eflZones],
        { knockout: { note: eflPlayoffNote } },
      ),
    },
  },
  'league-two': {
    seasons: {
      '2024': confirmed(
        [promotion(1, 3), promotionPlayoff(4, 7), relegation(23, 24)],
        EFL_TIEBREAKS,
        [SRC.efl, SRC.eflZones],
        { knockout: { note: eflPlayoffNote } },
      ),
    },
  },

  // ─── Espanha ───
  'la-liga': {
    seasons: {
      '2024': confirmed(
        [champions(1, 5), europa(6), conference(7), relegation(18, 20)],
        SPAIN_TIEBREAKS,
        [SRC.juizFase1],
      ),
    },
    default: confirmed(
      [champions(1, 4), europa(5), conference(6), relegation(18, 20)],
      SPAIN_TIEBREAKS,
      [SRC.juizFase1],
    ),
  },
  'laliga-hypermotion': {
    seasons: {
      '2024': confirmed(
        [promotion(1, 2), promotionPlayoff(3, 6), relegation(19, 22)],
        SPAIN_TIEBREAKS,
        [
          '22 clubes; 2 sobem direto, 3º a 6º no playoff, 19º a 22º caem; desempate por pontos, confronto direto (pontos e saldo, só com os dois jogos feitos), saldo e gols: https://en.wikipedia.org/wiki/2024%E2%80%9325_Segunda_Divisi%C3%B3n (mesmo critério da La Liga, conferido na etapa Mundo)',
        ],
        {
          knockout: {
            note: 'Playoff de acesso em ida e volta; os jogos ficam fora da tabela.',
          },
        },
      ),
    },
  },

  // ─── Itália e Alemanha ───
  'serie-a-italia': {
    seasons: {},
    default: confirmed(
      [champions(1, 4), europa(5), conference(6), relegation(18, 20)],
      SPAIN_TIEBREAKS,
      [SRC.juizFase1],
      { notes: ['O jogo extra da Serie A (título e último rebaixado) fica de fora.'] },
    ),
  },
  bundesliga: {
    seasons: {},
    default: confirmed(
      [champions(1, 4), europa(5), conference(6), relegationPlayoff(16), relegation(17, 18)],
      ['goalDifference', 'goalsFor', 'headToHead', 'awayGoalsFor'],
      [SRC.juizFase1],
    ),
  },

  // ─── França ───
  'ligue-1': {
    seasons: {},
    default: confirmed(
      [
        champions(1, 3),
        zone(
          'TOP_QUALIFYING',
          'Pré-Champions',
          'na zona da fase preliminar da Champions League',
          4,
        ),
        europa(5),
        conference(6),
        relegationPlayoff(16),
        relegation(17, 18),
      ],
      LIGUE_TIEBREAKS,
      [SRC.juizFase1],
    ),
  },
  'ligue-2': {
    seasons: {
      '2024': confirmed(
        [promotion(1, 2), promotionPlayoff(3, 5), relegationPlayoff(16), relegation(17, 18)],
        LIGUE_TIEBREAKS,
        [
          'LFP, critérios da Ligue 2 BKT 2024/25 (saldo; confronto direto: pontos, saldo, gols, gols fora; gols; gols fora; disciplina): https://ligue1.com/fr/articles/l1_article_2161-classement-comment-departager-les-equipes-a-egalite-l2',
          'Faixas de 2024/25 (18 clubes; 3º a 5º no playoff de acesso, 16º no de rebaixamento): https://en.wikipedia.org/wiki/2024%E2%80%9325_Ligue_2',
        ],
        {
          knockout: { note: 'Playoffs de acesso e de rebaixamento ficam fora da tabela.' },
          notes: ['Os gols fora no confronto direto (critério 5 da LFP) ficam de fora.'],
        },
      ),
    },
  },

  // ─── Arábia Saudita ───
  'saudi-pro-league': {
    seasons: {
      '2024': {
        zones: [relegation(16, 18)],
        zonesStatus: 'fonte secundária',
        tiebreaks: DEFAULT_TIEBREAKS,
        tiebreakStatus: 'a confirmar',
        sources: [
          '18 clubes e 3 rebaixados em 2024/25: https://en.wikipedia.org/wiki/2024%E2%80%9325_Saudi_Pro_League',
        ],
        notes: [
          'Vagas na Champions da AFC dependem da Copa do Rei e da AFC: ficaram fora das faixas.',
          'A Wikipedia lista confronto direto (pontos e saldo) antes do saldo geral; o regulamento oficial da SPL não estava acessível. Confirmado, troque por ["headToHead", "goalDifference", "goalsFor"].',
        ],
      },
    },
  },

  // ─── Estados Unidos e Canadá ───
  mls: {
    seasons: {
      '2024': confirmed(
        [],
        [
          'wins',
          'goalDifference',
          'goalsFor',
          'awayGoalDifference',
          'awayGoalsFor',
          'homeGoalDifference',
          'homeGoalsFor',
        ],
        [
          'MLS, desempate da temporada regular de 2024 (vitórias, saldo, gols, disciplina, saldo e gols fora, saldo e gols em casa, sorteio): https://mlssoccer.com/news/tiebreakers-for-2024-mls-regular-season-standings',
          'Playoffs de 2024 (9 por conferência; 8º x 9º no wild card; 1ª rodada em melhor de 3): https://en.wikipedia.org/wiki/2024_MLS_Cup_playoffs',
        ],
        {
          groups: {
            mode: 'membership',
            label: 'Conferência',
            zones: [
              zone('TOP', 'Playoffs', 'classificado à 1ª rodada dos playoffs', 1, 7),
              zone('TOP_QUALIFYING', 'Wild card', 'na zona do wild card', 8, 9),
            ],
          },
          knockout: {
            bestOf: { 'Primeira rodada dos playoffs': 3 },
            note: 'Wild card em jogo único (empate vai direto aos pênaltis). Primeira rodada em melhor de 3 jogos (jogo empatado vai aos pênaltis). Depois, jogo único com prorrogação e pênaltis.',
          },
          notes: [
            'A tabela geral é a do Supporters’ Shield; a vaga nos playoffs é por conferência.',
            'O critério de disciplina (4º) fica de fora.',
          ],
        },
      ),
    },
  },

  // ─── Continentais ───
  'champions-league': {
    seasons: {
      '2024': confirmed(
        [
          zone('TOP', 'Oitavas de final', 'classificado às oitavas de final', 1, 8),
          zone('TOP_QUALIFYING', 'Playoff do mata-mata', 'na zona do playoff do mata-mata', 9, 24),
          zone('RELEGATION', 'Eliminado', 'na zona de eliminação', 25, 36),
        ],
        [
          'goalDifference',
          'goalsFor',
          'awayGoalsFor',
          'wins',
          'awayWins',
          'opponentsPoints',
          'opponentsGoalDifference',
          'opponentsGoalsFor',
        ],
        [
          'UEFA, Regulamento da Champions League 2024/25, art. 18 (igualdade de pontos na fase de liga) — lista em https://en.wikipedia.org/wiki/2024%E2%80%9325_UEFA_Champions_League_league_phase',
          'UEFA, como se desempata a fase de liga: https://uefa.com/uefachampionsleague/news/0291-1bd88ae04870-e1e038c319e3-1000--champions-league-league-phase-standings-how-teams-level-on-',
          'API-Football: fase de liga com rodadas "League Stage …": https://www.api-football.com/news/post/uefa-champions-league-20262027-sports-data-explained-with-api-football',
        ],
        {
          knockout: {
            note: 'Playoff do mata-mata e mata-mata em ida e volta: agregado, prorrogação e pênaltis (sem gol fora). Final em jogo único.',
          },
          notes: [
            'Os critérios dos adversários (pontos, saldo e gols somados) só valem depois da 8ª rodada; antes, vale a ordem alfabética (texto da UEFA para 2026/27; para 2024/25, a confirmar).',
            'Cartões e coeficiente da UEFA ficam de fora.',
          ],
        },
      ),
    },
  },
  libertadores: {
    seasons: {},
    default: confirmed([], ['goalDifference', 'goalsFor', 'awayGoalsFor'], [SRC.juizFase1], {
      groups: {
        mode: 'played',
        label: 'Grupo',
        zones: [
          zone('TOP', 'Oitavas de final', 'classificado às oitavas', 1, 2),
          zone('SECOND', 'Sul-Americana', 'vai para a Sul-Americana', 3, 3),
        ],
      },
      knockout: { note: NO_AWAY_GOAL },
      notes: ['O ranking da Conmebol (último critério dos grupos) fica de fora.'],
    }),
  },
};

// ─────────────── estaduais (JSON) ───────────────

const TIEBREAK_VALUES = [
  'wins',
  'goalDifference',
  'goalsFor',
  'awayGoalsFor',
  'headToHead',
  'headToHeadPair',
  'headToHeadGoals',
  'awayWins',
  'awayGoalDifference',
  'homeGoalsFor',
  'homeGoalDifference',
  'opponentsPoints',
  'opponentsGoalDifference',
  'opponentsGoalsFor',
] as const satisfies readonly Tiebreak[];

// .strict(): campo com nome errado ("tiebreak", "zone ") dá erro em vez de ser ignorado
const zoneSchema = z
  .strictObject({
    zone: z.enum(['TOP', 'TOP_QUALIFYING', 'SECOND', 'THIRD', 'RELEGATION_PLAYOFF', 'RELEGATION']),
    label: z.string().min(1),
    text: z.string().min(1),
    from: z.number().int().positive(),
    to: z.number().int().positive(),
  })
  .refine((zn) => zn.from <= zn.to, { message: 'faixa com "from" maior que "to"' });
const status = z.enum(['confirmado', 'fonte secundária', 'a confirmar']);
const rulesSchema = z.strictObject({
  zones: z.array(zoneSchema),
  zonesStatus: status,
  tiebreaks: z.array(z.enum(TIEBREAK_VALUES)),
  tiebreakStatus: status,
  groups: z
    .strictObject({
      mode: z.enum(['played', 'membership']),
      label: z.string(),
      zones: z.array(zoneSchema),
      tiebreaks: z.array(z.enum(TIEBREAK_VALUES)).optional(),
    })
    .optional(),
  knockout: z
    .strictObject({
      onDraw: z.record(z.string(), z.enum(['penalties', 'away', 'betterPlaced'])).optional(),
      bestOf: z.record(z.string(), z.number().int().positive()).optional(),
      note: z.string(),
    })
    .optional(),
  tableStages: z.array(z.enum(['LEAGUE', 'GROUP'])).optional(),
  sources: z.array(z.string()),
  notes: z.array(z.string()).optional(),
});
const stateFileSchema = z.record(
  z.string(),
  z.strictObject({
    /** Comentário livre para quem edita o arquivo. */
    about: z.string().optional(),
    seasons: z.record(z.string(), rulesSchema),
  }),
);

export const STATES_FILE = new URL('./data/estaduais.json', import.meta.url);

/** Lê e confere o arquivo dos estaduais (erro claro se alguém editar errado). */
export function readStateFormats(
  file: URL | string = STATES_FILE,
): Record<string, CompetitionFormat> {
  const parsed = stateFileSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
  if (!parsed.success)
    throw new Error(
      `estaduais.json inválido: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`,
    );
  return Object.fromEntries(
    Object.entries(parsed.data).map(([slug, f]) => [slug, { seasons: f.seasons }]),
  );
}

let all: Record<string, CompetitionFormat> | null = null;
export const competitionFormats = () => (all ??= { ...FORMATS, ...readStateFormats() });

/** Regra padrão de quem não tem regulamento conferido. */
export const UNCONFIRMED: CompetitionRules = {
  zones: [],
  zonesStatus: 'a confirmar',
  tiebreaks: DEFAULT_TIEBREAKS,
  tiebreakStatus: 'a confirmar',
  sources: [],
};

/** Regra da temporada: a própria, senão a padrão da competição, senão "a confirmar". */
export function rulesForSlug(slug: string | null, season: string): CompetitionRules {
  if (!slug) return UNCONFIRMED;
  const f = competitionFormats()[slug];
  return f?.seasons[season] ?? f?.default ?? UNCONFIRMED;
}
