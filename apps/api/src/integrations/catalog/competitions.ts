import type { StandingZoneInfo } from '@pf/shared';
import { BRAZIL_TIEBREAKS, type Tiebreak } from '../../domain/standings';

/**
 * Faixas da tabela por competição (chave: provedor:id externo, ou
 * provedor:id:temporada quando uma temporada foge da regra). São a divisão
 * pela posição, apenas indicativa: campeões de copas e decisões das
 * confederações mudam as vagas de verdade.
 */
export const STANDING_ZONES: Record<string, StandingZoneInfo[]> = {
  'api-football:71': [
    { zone: 'TOP', label: 'Libertadores', text: 'na zona da Libertadores', from: 1, to: 4 },
    {
      zone: 'TOP_QUALIFYING',
      label: 'Pré-Libertadores',
      text: 'na zona da pré-Libertadores',
      from: 5,
      to: 6,
    },
    { zone: 'SECOND', label: 'Sul-Americana', text: 'na zona da Sul-Americana', from: 7, to: 12 },
    {
      zone: 'RELEGATION',
      label: 'Rebaixamento',
      text: 'na zona de rebaixamento',
      from: 17,
      to: 20,
    },
  ],
  'api-football:72': [
    { zone: 'TOP', label: 'Acesso', text: 'na zona de acesso', from: 1, to: 4 },
    {
      zone: 'RELEGATION',
      label: 'Rebaixamento',
      text: 'na zona de rebaixamento',
      from: 17,
      to: 20,
    },
  ],
  // Premier League: 4 vagas na Champions, 1 na Europa League e 1 na Conference
  'api-football:39': [
    { zone: 'TOP', label: 'Champions League', text: 'na zona da Champions League', from: 1, to: 4 },
    { zone: 'SECOND', label: 'Europa League', text: 'na zona da Europa League', from: 5, to: 5 },
    {
      zone: 'THIRD',
      label: 'Conference League',
      text: 'na zona da Conference League',
      from: 6,
      to: 6,
    },
    {
      zone: 'RELEGATION',
      label: 'Rebaixamento',
      text: 'na zona de rebaixamento',
      from: 18,
      to: 20,
    },
  ],
  // 2024/25: a Inglaterra ganhou uma vaga extra na Champions pelo desempenho europeu
  'api-football:39:2024': [
    { zone: 'TOP', label: 'Champions League', text: 'na zona da Champions League', from: 1, to: 5 },
    { zone: 'SECOND', label: 'Europa League', text: 'na zona da Europa League', from: 6, to: 6 },
    {
      zone: 'THIRD',
      label: 'Conference League',
      text: 'na zona da Conference League',
      from: 7,
      to: 7,
    },
    {
      zone: 'RELEGATION',
      label: 'Rebaixamento',
      text: 'na zona de rebaixamento',
      from: 18,
      to: 20,
    },
  ],
};

/** Faixas de uma temporada: a regra própria dela, senão a da competição. */
export function standingZones(provider: string, externalId: string, season: string) {
  return (
    STANDING_ZONES[`${provider}:${externalId}:${season}`] ??
    STANDING_ZONES[`${provider}:${externalId}`] ??
    []
  );
}

/** Faixa de uma posição (null fora das faixas). */
export const zoneAt = (zones: StandingZoneInfo[], position: number) =>
  zones.find((z) => position >= z.from && position <= z.to) ?? null;

/**
 * Desempate depois dos pontos, por competição (padrão: o do Brasileirão).
 * Premier League: saldo e gols marcados (o confronto direto só entra depois).
 */
const TIEBREAKS: Record<string, Tiebreak[]> = {
  'api-football:39': ['goalDifference', 'goalsFor'],
};

export const tiebreaksFor = (provider: string, externalId: string) =>
  TIEBREAKS[`${provider}:${externalId}`] ?? BRAZIL_TIEBREAKS;
