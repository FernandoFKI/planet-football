import type { StandingZone } from '@pf/shared';

/**
 * Faixas da tabela por competição (chave: provedor:id externo).
 * Regras do Brasileirão mudam de ano a ano e dependem de quem vence as copas;
 * isto é a divisão padrão, apenas indicativa.
 */
export const STANDING_ZONES: Record<
  string,
  { zone: StandingZone; label: string; from: number; to: number }[]
> = {
  'api-football:71': [
    { zone: 'LIBERTADORES', label: 'Libertadores', from: 1, to: 4 },
    { zone: 'PRE_LIBERTADORES', label: 'Pré-Libertadores', from: 5, to: 6 },
    { zone: 'SUDAMERICANA', label: 'Sul-Americana', from: 7, to: 12 },
    { zone: 'RELEGATION', label: 'Rebaixamento', from: 17, to: 20 },
  ],
  'api-football:72': [
    { zone: 'LIBERTADORES', label: 'Acesso', from: 1, to: 4 },
    { zone: 'RELEGATION', label: 'Rebaixamento', from: 17, to: 20 },
  ],
};
